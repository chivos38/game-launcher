'use strict';

/* Auto-detection of voice / chat apps for the onboarding wizard.
   Checks the usual install folders (incl. versioned sub-folders) and
   Desktop / Start Menu shortcuts. No network, no registry, no writes. */

const fs = require('fs');
const path = require('path');
const { shell } = require('electron');

const PF = process.env['ProgramFiles'] || 'C:\\Program Files';
const PF86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
const LOCAL = process.env['LOCALAPPDATA'] || '';
const ROAM = process.env['APPDATA'] || '';
const USER = process.env['USERPROFILE'] || '';
const PUBLIC = process.env['PUBLIC'] || 'C:\\Users\\Public';

function dir(...parts) {
  const list = parts.filter(Boolean);
  if (!list.length) return '';
  return path.join(...list);
}

const APPS = [
  {
    id: 'wechat',
    name: 'WeChat',
    exes: ['WeChat.exe', 'Weixin.exe'],
    roots: [
      dir(PF, 'Tencent', 'WeChat'), dir(PF86, 'Tencent', 'WeChat'),
      dir(PF, 'Tencent', 'Weixin'), dir(PF86, 'Tencent', 'Weixin'),
      dir(LOCAL, 'Programs', 'WeChat'), dir(LOCAL, 'Programs', 'Weixin'),
      dir(PF, 'WeChat'), dir(PF86, 'WeChat')
    ],
    link: /^(wechat|weixin|微信|微信电脑版)/i
  },
  {
    id: 'qq',
    name: 'QQ',
    exes: ['QQ.exe'],
    roots: [
      dir(PF, 'Tencent', 'QQNT'), dir(PF86, 'Tencent', 'QQNT'),
      dir(PF86, 'Tencent', 'QQ', 'Bin'), dir(PF, 'Tencent', 'QQ', 'Bin'),
      dir(LOCAL, 'Programs', 'Tencent', 'QQNT'), dir(LOCAL, 'Tencent', 'QQ'),
      dir(PF, 'Tencent', 'QQ'), dir(PF86, 'Tencent', 'QQ')
    ],
    link: /^qq$/i
  },
  {
    id: 'discord',
    name: 'Discord',
    exes: ['Discord.exe'],
    roots: [dir(LOCAL, 'Discord'), dir(PF, 'Discord'), dir(PF86, 'Discord')],
    link: /^discord$/i
  },
  {
    id: 'teamspeak',
    name: 'TeamSpeak',
    exes: ['ts3client_win64.exe', 'ts3client_win32.exe'],
    roots: [
      dir(PF, 'TeamSpeak 3 Client'), dir(PF86, 'TeamSpeak 3 Client'),
      dir(LOCAL, 'Programs', 'TeamSpeak 3 Client')
    ],
    link: /^team\s*speak/i
  },
  {
    id: 'mumble',
    name: 'Mumble',
    exes: ['mumble.exe'],
    roots: [dir(PF, 'Mumble'), dir(PF86, 'Mumble'), dir(LOCAL, 'Programs', 'Mumble')],
    link: /^mumble/i
  },
  {
    id: 'kook',
    name: 'KOOK',
    exes: ['KOOK.exe'],
    roots: [dir(LOCAL, 'Programs', 'KOOK'), dir(LOCAL, 'KOOK'), dir(PF, 'KOOK'), dir(PF86, 'KOOK')],
    link: /^(kook|开黑啦)/i
  },
  {
    id: 'kakaotalk',
    name: 'KakaoTalk',
    exes: ['KakaoTalk.exe'],
    roots: [
      dir(LOCAL, 'Kakao', 'KakaoTalk'), dir(PF, 'Kakao', 'KakaoTalk'),
      dir(PF86, 'Kakao', 'KakaoTalk'), dir(LOCAL, 'Programs', 'KakaoTalk')
    ],
    link: /^kakaotalk/i
  },
  {
    id: 'line',
    name: 'LINE',
    exes: ['LINE.exe'],
    roots: [dir(LOCAL, 'LINE'), dir(PF, 'LINE'), dir(PF86, 'LINE'), dir(LOCAL, 'Programs', 'LINE')],
    link: /^line$/i
  },
  {
    id: 'telegram',
    name: 'Telegram',
    exes: ['Telegram.exe'],
    roots: [
      dir(ROAM, 'Telegram Desktop'), dir(LOCAL, 'Telegram Desktop'),
      dir(PF, 'Telegram Desktop'), dir(PF86, 'Telegram Desktop')
    ],
    link: /^telegram/i
  }
];

function isFile(candidate) {
  try { return fs.statSync(candidate).isFile(); } catch (_) { return false; }
}

function isDir(candidate) {
  try { return fs.statSync(candidate).isDirectory(); } catch (_) { return false; }
}

/* Breadth-first search inside an app's own folders (bounded, max depth 2). */
function searchIn(root, exeSet) {
  if (!root || !isDir(root)) return '';
  const direct = [...exeSet].find(name => isFile(path.join(root, name)));
  if (direct) return path.join(root, direct);

  let level = [root];
  for (let depth = 0; depth < 2; depth++) {
    const next = [];
    for (const base of level) {
      let entries;
      try { entries = fs.readdirSync(base, { withFileTypes: true }); } catch (_) { continue; }
      let budget = 60;
      for (const entry of entries) {
        if (budget-- <= 0) break;
        const full = path.join(base, entry.name);
        if (entry.isFile() && exeSet.has(entry.name.toLowerCase())) return full;
        if (entry.isDirectory()) next.push(full);
      }
      if (next.length > 80) next.length = 80;
    }
    level = next;
    if (!level.length) break;
  }
  return '';
}

function shortcutDirs() {
  const dirs = [
    dir(USER, 'Desktop'),
    dir(USER, 'OneDrive', 'Desktop'),
    dir(PUBLIC, 'Desktop'),
    dir(ROAM, 'Microsoft', 'Windows', 'Start Menu', 'Programs')
  ];
  return [...new Set(dirs.filter(isDir))];
}

function collectLnk(root, list, depth) {
  let entries;
  try { entries = fs.readdirSync(root, { withFileTypes: true }); } catch (_) { return; }
  for (const entry of entries) {
    const full = path.join(root, entry.name);
    if (entry.isFile() && /\.lnk$/i.test(entry.name)) list.push(full);
    else if (entry.isDirectory() && depth > 0) collectLnk(full, list, depth - 1);
  }
}

/* Shortcut targets sometimes come back as 8.3 short paths (USER~1) —
   prefer the readable long form when the OS can resolve it. */
function longPath(candidate) {
  try { return fs.realpathSync.native(candidate); } catch (_) { return candidate; }
}

function shortcutTargets() {
  const links = [];
  for (const root of shortcutDirs()) {
    collectLnk(root, links, root.toLowerCase().includes('start menu') ? 2 : 1);
  }
  const targets = [];
  for (const lnk of links) {
    let detail;
    try { detail = shell.readShortcutLink(lnk); } catch (_) { continue; }
    if (detail && detail.target && isFile(detail.target)) {
      targets.push({ title: path.basename(lnk, path.extname(lnk)), target: longPath(detail.target) });
    }
  }
  return targets;
}

function scanApps() {
  const links = shortcutTargets();
  const found = [];

  for (const app of APPS) {
    const exeSet = new Set(app.exes.map(name => name.toLowerCase()));
    let hit = '';

    for (const root of app.roots) {
      hit = searchIn(root, exeSet);
      if (hit) break;
    }

    if (!hit) {
      for (const link of links) {
        const title = String(link.title || '').trim();
        const exeName = path.basename(link.target);
        if (app.link.test(title) || exeSet.has(exeName.toLowerCase())) {
          hit = link.target;
          break;
        }
      }
    }

    if (hit) found.push({ id: app.id, name: app.name, path: hit });
  }

  return found;
}

module.exports = { APPS, scanApps };
