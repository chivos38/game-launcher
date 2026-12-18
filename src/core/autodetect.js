'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const config = require('./config');
const steam = require('./steam');

function env(name, fallback) {
  return process.env[name] || fallback;
}

function exists(p) {
  if (!p) return false;
  try { return fs.existsSync(p); } catch (_) { return false; }
}

function firstExisting(candidates) {
  for (const p of candidates) if (exists(p)) return p;
  return '';
}

function findTeams() {
  const local = env('LOCALAPPDATA', path.join(os.homedir(), 'AppData', 'Local'));
  const packages = path.join(local, 'Packages');
  let found = '';
  try {
    for (const entry of fs.readdirSync(packages)) {
      if (!/^MSTeams/i.test(entry)) continue;
      const candidate = path.join(
        packages, entry, 'LocalCache', 'Microsoft', 'WindowsApps', 'ms-teams.exe'
      );
      if (exists(candidate)) { found = candidate; break; }
    }
  } catch (_) { /* no Store build */ }
  if (found) return found;
  return firstExisting([
    path.join(env('ProgramFiles(x86)', 'C:\\Program Files (x86)'), 'Microsoft', 'Teams', 'current', 'Teams.exe'),
    path.join(env('ProgramFiles', 'C:\\Program Files'), 'Microsoft', 'Teams', 'current', 'Teams.exe')
  ]);
}

function findRadmin() {
  return firstExisting([
    path.join(env('ProgramFiles(x86)', 'C:\\Program Files (x86)'), 'Radmin VPN', 'RvRvpnGui.exe'),
    path.join(env('ProgramFiles', 'C:\\Program Files'), 'Radmin VPN', 'RvRvpnGui.exe')
  ]);
}

function findBg3() {
  return steam.findInLibraries('steamapps/common/Baldurs Gate 3/bin/bg3_dx11.exe');
}

function findTrainer() {
  const roots = [
    'D:\\Programs\\BG3',
    path.join(os.homedir(), 'Desktop'),
    path.join(os.homedir(), 'Downloads'),
    'C:\\Games'
  ];
  for (const root of roots) {
    if (!exists(root)) continue;
    const queue = [{ dir: root, depth: 0 }];
    while (queue.length) {
      const { dir, depth } = queue.shift();
      let entries = [];
      try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { continue; }
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (depth < 2) queue.push({ dir: full, depth: depth + 1 });
        } else if (entry.isFile() && /trainer/i.test(entry.name) && /bg3|baldur/i.test(entry.name)) {
          return full;
        }
      }
    }
  }
  return '';
}

function findFortnite() {
  const candidates = [
    ['C:\\Program Files\\Epic Games\\Fortnite', 'FortniteGame\\Binaries\\Win64\\FortniteClient-Win64-Shipping_EAC_EOS.exe'],
    ['D:\\Epic Games\\Fortnite', 'FortniteGame\\Binaries\\Win64\\FortniteClient-Win64-Shipping_EAC_EOS.exe'],
    ['E:\\Epic Games\\Fortnite', 'FortniteGame\\Binaries\\Win64\\FortniteClient-Win64-Shipping_EAC_EOS.exe']
  ];
  for (const [root, rel] of candidates) {
    const p = path.join(root, rel);
    if (exists(p)) return p;
  }
  const dat = 'C:\\ProgramData\\Epic\\UnrealEngineLauncher\\LauncherInstalled.dat';
  try {
    const json = JSON.parse(fs.readFileSync(dat, 'utf8'));
    for (const inst of json.InstallationList || []) {
      if (inst.AppName !== 'Fortnite') continue;
      const p = path.join(inst.InstallLocation, 'FortniteGame\\Binaries\\Win64\\FortniteClient-Win64-Shipping_EAC_EOS.exe');
      if (exists(p)) return p;
    }
  } catch (_) { /* no Epic launcher data */ }
  return '';
}

function findGenshin() {
  return firstExisting([
    'C:\\Program Files\\HoYoPlay\\games\\Genshin Impact game\\GenshinImpact.exe',
    'D:\\HoYoPlay\\games\\Genshin Impact game\\GenshinImpact.exe',
    'D:\\Program Files\\HoYoPlay\\games\\Genshin Impact game\\GenshinImpact.exe'
  ]);
}

function findBrowsers() {
  const whale = firstExisting([
    'C:\\Program Files\\Naver\\Naver Whale\\Application\\whale.exe',
    'C:\\Program Files (x86)\\Naver\\Naver Whale\\Application\\whale.exe'
  ]);
  const edge = firstExisting([
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
  ]);
  return { whale: whale || edge, edge: edge || whale };
}

function item(name, target, options) {
  if (!target) return null;
  return Object.assign({
    name, path: target, args: '', proc: '', delay: 0, isDefault: false
  }, options || {});
}

function compact(items) {
  return items.filter(Boolean);
}

const VK_URL = 'https://vk.ru/im/convo/324766294?entrypoint=list_all';
const MAP_URL = 'https://act.hoyolab.com/ys/app/interactive-map';

function runSetup() {
  const checks = [];
  const add = (name, target, note) => {
    checks.push({
      name,
      path: target || '',
      state: target ? 'ok' : 'miss',
      detail: target ? (note || 'найдено') : 'не найдено — можно пропустить'
    });
  };

  const teams = findTeams();
  const radmin = findRadmin();
  const bg3 = findBg3();
  const trainer = findTrainer();
  const fortnite = findFortnite();
  const genshin = findGenshin();
  const browsers = findBrowsers();

  add('Microsoft Teams', teams);
  add('Radmin VPN', radmin);
  add("Baldur's Gate 3", bg3);
  add('Трейнер BG3', trainer);
  add('Counter-Strike 2', 'steam://rungameid/730', 'запуск через Steam · VAC OK');
  add('Fortnite', fortnite);
  add('Genshin Impact', genshin);
  add('Браузер', browsers.whale || browsers.edge);

  const games = [];
  games.push({
    name: 'BG3',
    items: compact([
      item('Microsoft Teams', teams),
      item('Radmin VPN', radmin),
      item('Трейнер BG3', trainer, { isDefault: true }),
      item("Baldur's Gate 3", bg3, { isDefault: true, delay: trainer ? 12 : 0 })
    ])
  });
  games.push({
    name: 'CS2',
    items: compact([
      item('Counter-Strike 2', 'steam://rungameid/730', { isDefault: true, proc: 'cs2' }),
      item('VK-чат', browsers.whale, { isDefault: true, args: VK_URL }),
      item('Microsoft Teams', teams)
    ])
  });
  games.push({
    name: 'Fortnite',
    items: compact([
      item('Fortnite', fortnite, { isDefault: true }),
      item('VK-чат', browsers.whale, { isDefault: true, args: VK_URL }),
      item('Microsoft Teams', teams)
    ])
  });
  games.push({
    name: 'Genshin',
    items: compact([
      item('Genshin Impact', genshin, { isDefault: true }),
      item('Интерактивная карта', browsers.edge, { isDefault: true, args: MAP_URL }),
      item('Microsoft Teams', teams)
    ])
  });

  config.saveGames(games);
  const ok = checks.filter(c => c.state === 'ok').length;
  config.writeReport([
    `Game Launcher setup — ${new Date().toLocaleString('ru-RU')}`,
    `Найдено ${ok} из ${checks.length}`,
    '',
    ...checks.map(c => `${c.name} : ${c.state === 'ok' ? '[OK]' : '[X]'} : ${c.path || 'НЕ НАЙДЕНО'}`)
  ]);

  return { checks, ok, total: checks.length, games: config.loadGames() };
}

module.exports = { runSetup };
