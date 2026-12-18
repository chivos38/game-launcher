'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

function steamPath() {
  try {
    const out = execFileSync(
      'reg',
      ['query', 'HKCU\\Software\\Valve\\Steam', '/v', 'SteamPath'],
      { encoding: 'utf8', windowsHide: true, timeout: 5000 }
    );
    const m = out.match(/SteamPath\s+REG_SZ\s+(.+)/i);
    if (m) return m[1].trim();
  } catch (_) { /* Steam not installed */ }
  return '';
}

function libraries() {
  const roots = new Set();

  const base = steamPath();
  if (base) roots.add(base);

  // Steam is often installed outside the registry value we can read, and reg.exe
  // may be unavailable — check the usual locations as well.
  const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const pf = process.env['ProgramFiles'] || 'C:\\Program Files';
  const local = process.env['LOCALAPPDATA'] || '';
  for (const name of ['Steam', 'SteamBeta']) {
    roots.add(path.join(pf86, name));
    roots.add(path.join(pf, name));
  }
  if (local) roots.add(path.join(local, 'Steam'));
  for (const guess of [
    'C:\\Steam', 'D:\\Steam', 'E:\\Steam',
    'C:\\Games\\Steam', 'D:\\Games\\Steam',
    'D:\\SteamLibrary', 'E:\\SteamLibrary', 'F:\\SteamLibrary',
    'D:\\Games\\SteamLibrary', 'E:\\Games\\SteamLibrary'
  ]) {
    roots.add(guess);
  }

  const libs = [...roots].filter(dir => {
    try { return fs.existsSync(path.join(dir, 'steamapps')); } catch (_) { return false; }
  });

  for (const dir of [...libs]) {
    try {
      const vdf = path.join(dir, 'steamapps', 'libraryfolders.vdf');
      const text = fs.readFileSync(vdf, 'utf8');
      const re = /"path"\s+"([^"]+)"/g;
      let m;
      while ((m = re.exec(text))) libs.push(m[1].replace(/\\\\/g, '\\'));
    } catch (_) { /* no extra libraries */ }
  }

  return [...new Set(libs)].filter(p => {
    try { return fs.existsSync(path.join(p, 'steamapps')); } catch (_) { return false; }
  });
}

function findInLibraries(relative) {
  const rel = relative.split('/').join('\\');
  for (const lib of libraries()) {
    const candidate = path.join(lib, rel);
    try { if (fs.existsSync(candidate)) return candidate; } catch (_) { /* ignore */ }
  }
  return '';
}

function scan() {
  const found = new Map();
  for (const lib of libraries()) {
    const dir = path.join(lib, 'steamapps');
    let files = [];
    try {
      files = fs.readdirSync(dir).filter(f => /^appmanifest_\d+\.acf$/i.test(f));
    } catch (_) { continue; }

    for (const file of files) {
      try {
        const text = fs.readFileSync(path.join(dir, file), 'utf8');
        const id = (text.match(/"appid"\s+"(\d+)"/) || [])[1];
        const name = (text.match(/"name"\s+"([^"]+)"/) || [])[1];
        if (!id || !name) continue;
        if (/Steam Runtime|Proton|Steamworks/i.test(name)) continue;
        if (!found.has(id)) found.set(id, { appid: id, name: name.trim() });
      } catch (_) { /* unreadable manifest */ }
    }
  }
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/* ------------------------------------------------------------------ */
/* Resolving a steam:// launch to a real Windows process               */
/* ------------------------------------------------------------------ */

function appIdFromUrl(url) {
  const m = String(url || '').match(/(?:rungameid|run)\/(\d+)/i);
  return m ? m[1] : '';
}

function installDir(appid) {
  for (const lib of libraries()) {
    const manifest = path.join(lib, 'steamapps', `appmanifest_${appid}.acf`);
    try {
      if (!fs.existsSync(manifest)) continue;
      const text = fs.readFileSync(manifest, 'utf8');
      const m = text.match(/"installdir"\s+"([^"]+)"/);
      if (!m) continue;
      const candidate = path.join(lib, 'steamapps', 'common', m[1]);
      if (fs.existsSync(candidate)) return candidate;
    } catch (_) { /* ignore */ }
  }
  return '';
}

const exeCache = new Map();

// Executable names inside the game folder — used to attach the real pid
// once Steam actually starts the game.
function processNames(appid) {
  const key = String(appid || '');
  if (!key) return [];
  if (exeCache.has(key)) return exeCache.get(key);

  const names = new Set();
  const root = installDir(key);
  if (root) {
    const skip = /(redist|installer|directx|vcredist|dotnet|support|tools?)$/i;
    const queue = [{ dir: root, depth: 0 }];
    let visited = 0;
    while (queue.length && visited < 500 && names.size < 60) {
      const { dir, depth } = queue.shift();
      let entries = [];
      try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { continue; }
      for (const entry of entries) {
        if (names.size >= 60 || visited >= 500) break;
        visited++;
        if (entry.isDirectory()) {
          if (depth < 4 && !skip.test(entry.name)) queue.push({ dir: path.join(dir, entry.name), depth: depth + 1 });
        } else if (/\.exe$/i.test(entry.name)) {
          names.add(entry.name.toLowerCase());
        }
      }
    }
  }

  const list = [...names];
  exeCache.set(key, list);
  return list;
}

module.exports = { steamPath, libraries, findInLibraries, scan, appIdFromUrl, installDir, processNames };
