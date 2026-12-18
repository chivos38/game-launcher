param(
  [Parameter(Mandatory = $true)][string]$LnkPath,
  [string]$AppId = 'ru.local.gamelauncher',
  [string]$BackupDir = '',
  [switch]$CheckOnly
)

$ErrorActionPreference = 'Stop'

$source = @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using Microsoft.Win32;

namespace GameLauncherPin
{
    public static class Pinner
    {
        const string Key = @"Software\Microsoft\Windows\CurrentVersion\Explorer\Taskband";
        const string PinnedRel = @"\Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar";

        [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
        static extern int SHParseDisplayName(string name, IntPtr bc, out IntPtr pidl, uint sfgao, out uint attr);
        [DllImport("shell32.dll")] static extern uint ILGetSize(IntPtr pidl);
        [DllImport("shell32.dll")] static extern IntPtr ILFindLastID(IntPtr pidl);
        [DllImport("shell32.dll")] static extern void ILFree(IntPtr pidl);
        [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
        static extern bool SHGetPathFromIDListW(IntPtr pidl, StringBuilder path);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        static extern IntPtr FindWindowW(string cls, string name);

        public static string PinnedFolder()
        {
            return Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData) + PinnedRel;
        }

        static byte[] Copy(IntPtr p)
        {
            int n = (int)ILGetSize(p);
            var b = new byte[n];
            Marshal.Copy(p, b, 0, n);
            return b;
        }

        static byte[] Parse(string path, bool lastOnly)
        {
            IntPtr p; uint a;
            Marshal.ThrowExceptionForHR(SHParseDisplayName(path, IntPtr.Zero, out p, 0, out a));
            try { return Copy(lastOnly ? ILFindLastID(p) : p); } finally { ILFree(p); }
        }

        static List<byte[]> Split(byte[] fav, bool resolve, out bool complete)
        {
            var list = new List<byte[]>();
            int o = 0;
            complete = true;
            if (fav == null) return list;
            complete = false;
            while (o < fav.Length)
            {
                if (!resolve)
                {
                    if (fav[o] == 0xFF) { complete = o == fav.Length - 1; return list; }
                    if (fav[o] != 0) return list;
                    o += 1;
                }
                if (o + 4 > fav.Length) return list;
                int cb = BitConverter.ToInt32(fav, o); o += 4;
                if (cb <= 0 || o + cb > fav.Length) return list;
                var e = new byte[cb];
                Buffer.BlockCopy(fav, o, e, 0, cb);
                list.Add(e);
                o += cb;
            }
            complete = resolve && o == fav.Length;
            return list;
        }

        static void Strict(RegistryKey k, out List<byte[]> favs, out List<byte[]> res)
        {
            bool a, b;
            favs = Split(k.GetValue("Favorites") as byte[], false, out a);
            res = Split(k.GetValue("FavoritesResolve") as byte[], true, out b);
            if (!a || !b || favs.Count != res.Count)
                throw new InvalidOperationException("UNSUPPORTED_LAYOUT");
        }

        static string PathOf(byte[] pidl)
        {
            IntPtr p = Marshal.AllocCoTaskMem(pidl.Length);
            try
            {
                Marshal.Copy(pidl, 0, p, pidl.Length);
                var sb = new StringBuilder(1024);
                return SHGetPathFromIDListW(p, sb) ? sb.ToString() : null;
            }
            finally { Marshal.FreeCoTaskMem(p); }
        }

        static byte[] Block(uint sig, byte[] payload, ushort firstBlockOffset)
        {
            var b = new byte[8 + payload.Length + 2];
            BitConverter.GetBytes((ushort)b.Length).CopyTo(b, 0);
            BitConverter.GetBytes(sig).CopyTo(b, 4);
            payload.CopyTo(b, 8);
            BitConverter.GetBytes(firstBlockOffset).CopyTo(b, b.Length - 2);
            return b;
        }

        static byte[] Str(string s)
        {
            var u = Encoding.Unicode.GetBytes(s + "\0");
            var b = new byte[2 + u.Length];
            b[0] = 2;
            u.CopyTo(b, 2);
            return b;
        }

        static byte[] TagItem(byte[] item, string appId)
        {
            ushort first = BitConverter.ToUInt16(item, item.Length - 2);
            if (first < 14 || first >= item.Length || BitConverter.ToUInt32(item, first + 4) != 0xBEEF0004)
                throw new InvalidOperationException("UNEXPECTED_ITEM");
            var ms = new MemoryStream();
            ms.Write(item, 0, item.Length);
            var blocks = new[] {
                Block(0xBEEF001E, Str("UserPinned"), first),
                Block(0xBEEF002B, BitConverter.GetBytes(DateTime.UtcNow.ToFileTimeUtc()), first),
                Block(0xBEEF001D, Str(appId), first)
            };
            foreach (var b in blocks) ms.Write(b, 0, b.Length);
            var o = ms.ToArray();
            BitConverter.GetBytes((ushort)o.Length).CopyTo(o, 0);
            return o;
        }

        static byte[] BuildPidl(List<byte[]> favs, string full, string appId)
        {
            foreach (var e in favs)
            {
                int i0 = BitConverter.ToUInt16(e, 0);
                if (i0 == 0 || i0 >= e.Length) continue;
                int i1 = BitConverter.ToUInt16(e, i0);
                if (i1 == 0 || i0 + i1 + 2 > e.Length) continue;
                if (e[2] != 0x1F) continue;
                if (Encoding.ASCII.GetString(e, i0, i1).IndexOf("TaskBar", StringComparison.Ordinal) < 0) continue;
                byte[] last = Parse(full, true);
                var item = new byte[last.Length - 2];
                Buffer.BlockCopy(last, 0, item, 0, item.Length);
                item = TagItem(item, appId);
                var pidl = new byte[i0 + i1 + item.Length + 2];
                Buffer.BlockCopy(e, 0, pidl, 0, i0 + i1);
                Buffer.BlockCopy(item, 0, pidl, i0 + i1, item.Length);
                return pidl;
            }
            throw new InvalidOperationException("NO_PREFIX");
        }

        static void WriteList(RegistryKey k, List<byte[]> favs, List<byte[]> res)
        {
            var f = new MemoryStream();
            var r = new MemoryStream();
            foreach (var e in favs)
            {
                f.WriteByte(0);
                f.Write(BitConverter.GetBytes(e.Length), 0, 4);
                f.Write(e, 0, e.Length);
            }
            f.WriteByte(0xFF);
            foreach (var e in res)
            {
                r.Write(BitConverter.GetBytes(e.Length), 0, 4);
                r.Write(e, 0, e.Length);
            }
            k.SetValue("Favorites", f.ToArray(), RegistryValueKind.Binary);
            k.SetValue("FavoritesResolve", r.ToArray(), RegistryValueKind.Binary);
            object ch = k.GetValue("FavoritesChanges");
            k.SetValue("FavoritesChanges", (ch is int ? (int)ch : 0) + 1, RegistryValueKind.DWord);
            if (k.GetValue("FavoritesVersion") == null) k.SetValue("FavoritesVersion", 3, RegistryValueKind.DWord);
        }

        static void StopExplorer()
        {
            foreach (var p in Process.GetProcessesByName("explorer"))
            {
                try { p.Kill(); } catch (Exception) { }
            }
            var until = DateTime.UtcNow.AddMilliseconds(700);
            while (DateTime.UtcNow < until)
            {
                if (Process.GetProcessesByName("explorer").Length == 0) break;
                Thread.Sleep(15);
            }
        }

        static void EnsureExplorer()
        {
            for (int i = 0; i < 80; i++)
            {
                if (FindWindowW("Shell_TrayWnd", null) != IntPtr.Zero) return;
                Thread.Sleep(100);
            }
            try
            {
                var psi = new ProcessStartInfo("explorer.exe");
                psi.UseShellExecute = true;
                Process.Start(psi);
            }
            catch (Exception) { }
        }

        static void SaveBackup(string backupDir, byte[] fav, byte[] res)
        {
            if (string.IsNullOrEmpty(backupDir)) return;
            try
            {
                Directory.CreateDirectory(backupDir);
                if (!File.Exists(Path.Combine(backupDir, "taskband-favorites.bin")))
                    File.WriteAllBytes(Path.Combine(backupDir, "taskband-favorites.bin"), fav ?? new byte[0]);
                if (!File.Exists(Path.Combine(backupDir, "taskband-resolve.bin")))
                    File.WriteAllBytes(Path.Combine(backupDir, "taskband-resolve.bin"), res ?? new byte[0]);
            }
            catch (Exception) { }
        }

        static void RestoreBackup(string backupDir, RegistryKey k)
        {
            if (string.IsNullOrEmpty(backupDir)) return;
            try
            {
                string fp = Path.Combine(backupDir, "taskband-favorites.bin");
                string rp = Path.Combine(backupDir, "taskband-resolve.bin");
                if (File.Exists(fp)) k.SetValue("Favorites", File.ReadAllBytes(fp), RegistryValueKind.Binary);
                if (File.Exists(rp)) k.SetValue("FavoritesResolve", File.ReadAllBytes(rp), RegistryValueKind.Binary);
            }
            catch (Exception) { }
        }

        public static string Run(string lnkPath, string appId, string backupDir, bool checkOnly)
        {
            if (!File.Exists(lnkPath)) return "ERR:NO_LNK";
            string full = Path.GetFullPath(lnkPath);
            string pinnedFolder = Path.GetFullPath(PinnedFolder());
            if (!string.Equals(Path.GetDirectoryName(full), pinnedFolder, StringComparison.OrdinalIgnoreCase))
                return "ERR:NOT_IN_PINNED_FOLDER";

            using (var k = Registry.CurrentUser.OpenSubKey(Key, false))
            {
                if (k == null) return "ERR:NO_TASKBAND";
                List<byte[]> favs, res;
                try { Strict(k, out favs, out res); }
                catch (InvalidOperationException) { return "ERR:UNSUPPORTED_LAYOUT"; }
                foreach (var e in favs)
                {
                    if (string.Equals(PathOf(e), full, StringComparison.OrdinalIgnoreCase)) return "ALREADY";
                }
                if (checkOnly) return "NOT_PINNED";
            }

            byte[] backupFav = null, backupRes = null;
            RegistryKey key = null;
            bool stopped = false;
            try
            {
                using (var rk = Registry.CurrentUser.OpenSubKey(Key, false))
                {
                    backupFav = rk.GetValue("Favorites") as byte[];
                    backupRes = rk.GetValue("FavoritesResolve") as byte[];
                }
                SaveBackup(backupDir, backupFav, backupRes);

                key = Registry.CurrentUser.OpenSubKey(Key, true);
                if (key == null) return "ERR:NO_TASKBAND";
                List<byte[]> favs, res;
                Strict(key, out favs, out res);
                byte[] pidl = BuildPidl(favs, full, appId);
                favs.Add(pidl);
                res.Add(File.ReadAllBytes(full));

                StopExplorer();
                stopped = true;
                Thread.Sleep(60);
                WriteList(key, favs, res);
                key.Close();
                key = null;
                EnsureExplorer();
                return "PINNED";
            }
            catch (InvalidOperationException ex)
            {
                try { if (key != null) { RestoreBackup(backupDir, key); key.Close(); } } catch (Exception) { }
                if (stopped) EnsureExplorer();
                return "ERR:" + ex.Message;
            }
            catch (Exception ex)
            {
                try { if (key != null) { RestoreBackup(backupDir, key); key.Close(); } } catch (Exception) { }
                if (stopped) EnsureExplorer();
                return "ERR:" + ex.GetType().Name;
            }
            finally
            {
                if (key != null) { try { key.Close(); } catch (Exception) { } }
            }
        }
    }
}
'@

try {
  Add-Type -TypeDefinition $source -Language CSharp
} catch {
  Write-Output ("ERR:COMPILE " + $_.Exception.Message)
  exit 0
}

$result = [GameLauncherPin.Pinner]::Run($LnkPath, $AppId, $BackupDir, [bool]$CheckOnly)
Write-Output $result
