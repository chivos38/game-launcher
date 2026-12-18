'use strict';

/* Dev-only mock of the preload bridge for offline layout screenshots. */

const games = [
  {
    name: 'Baldur\u2019s Gate 3',
    hours: 12.5,
    hidden: false,
    added: 1765259200000,
    sigil: '',
    items: [
      { name: 'Baldur\u2019s Gate 3', path: 'steam://rungameid/1086940', args: '-novid', proc: 'bg3_dx11', delay: 0, isDefault: true, missing: false },
      { name: 'BG3 Mod Manager', path: 'C:\\Games\\BG3\\ModManager.exe', args: '-silent', proc: '', delay: 4, isDefault: true, missing: false },
      { name: 'ReShade Injector', path: 'C:\\Games\\BG3\\reshade.exe', args: '', proc: '', delay: 8, isDefault: false, missing: true }
    ]
  },
  {
    name: 'Counter-Strike 2',
    hours: 0,
    hidden: false,
    added: 1765518400000,
    sigil: '',
    items: [
      { name: 'Counter-Strike 2', path: 'steam://rungameid/730', args: '-novid', proc: 'cs2', delay: 0, isDefault: true, missing: false },
      { name: 'Warmup Server', path: 'steam://connect/185.0.0.1:27015', args: '', proc: '', delay: 6, isDefault: false, missing: false },
      { name: 'Voice Config', path: 'C:\\CS2\\cfg\\voice.exe', args: '', proc: '', delay: 2, isDefault: false, missing: false }
    ]
  },
  {
    name: 'Fortnite',
    hours: 4,
    hidden: false,
    added: 1765777600000,
    sigil: '',
    items: [
      { name: 'Fortnite', path: 'com.epicgames.launcher://apps/fn', args: '', proc: '', delay: 0, isDefault: true, missing: false },
      { name: 'Performance Mode', path: 'C:\\Fortnite\\perf.bat', args: '', proc: '', delay: 1, isDefault: true, missing: false }
    ]
  },
  {
    name: 'Genshin Impact',
    hours: 0,
    hidden: false,
    added: 1766036800000,
    sigil: '',
    items: [
      { name: 'Genshin Impact', path: 'C:\\Games\\Genshin\\GenshinImpact.exe', args: '', proc: '', delay: 0, isDefault: true, missing: false },
      { name: 'FPS Unlock', path: 'C:\\Games\\Genshin\\unlock.exe', args: '-fps 144', proc: '', delay: 3, isDefault: true, missing: false },
      { name: 'Better Frames', path: 'C:\\Games\\Genshin\\bf.exe', args: '', proc: '', delay: 5, isDefault: false, missing: false },
      { name: 'Controller Bridge', path: 'C:\\Tools\\ds4.exe', args: '', proc: '', delay: 7, isDefault: false, missing: false }
    ]
  },
  {
    name: 'Cyberpunk 2077',
    hours: 31,
    hidden: false,
    added: 1766296000000,
    sigil: '',
    items: [
      { name: 'Cyberpunk 2077', path: 'steam://rungameid/1091500', args: '--launcher-skip', proc: '', delay: 0, isDefault: true, missing: false },
      { name: 'CET Console', path: 'C:\\CP2077\\bin\\cet.exe', args: '', proc: '', delay: 4, isDefault: true, missing: false }
    ]
  },
  {
    name: 'Elden Ring',
    hours: 0,
    hidden: false,
    added: 1766555200000,
    sigil: '111111101000101000101000101000101000101111101000101',
    items: [
      { name: 'Elden Ring', path: 'steam://rungameid/1245620', args: '', proc: '', delay: 0, isDefault: true, missing: false },
      { name: 'Seamless Co-op', path: 'C:\\ER\\coop.exe', args: '', proc: '', delay: 3, isDefault: false, missing: false },
      { name: 'FPS Cap', path: 'C:\\ER\\cap.exe', args: '60', proc: '', delay: 1, isDefault: true, missing: false }
    ]
  },
  {
    name: 'Doom Eternal',
    hours: 8,
    hidden: true,
    added: 1766814400000,
    sigil: '',
    items: [
      { name: 'Doom Eternal', path: 'steam://rungameid/782330', args: '', proc: '', delay: 0, isDefault: true, missing: false },
      { name: 'Trainer', path: 'C:\\Doom\\trainer.exe', args: '', proc: '', delay: 6, isDefault: false, missing: true }
    ]
  }
];

const stats = {
  games: {
    'Baldur\u2019s Gate 3': { auto: 7830 },
    'Counter-Strike 2': { auto: 15240 },
    'Cyberpunk 2077': { auto: 4200 },
    'Doom Eternal': { auto: 960 }
  }
};

const running = {
  sessions: [
    { id: 'a1', game: 'Counter-Strike 2', itemName: 'Counter-Strike 2', pid: 14120, exe: 'cs2.exe', startedAt: new Date(Date.now() - 754000).toISOString(), seconds: 754 },
    { id: 'a2', game: 'Counter-Strike 2', itemName: 'Voice Config', pid: 14188, exe: 'voice.exe', startedAt: new Date(Date.now() - 750000).toISOString(), seconds: 750 }
  ],
  games: [{ name: 'Counter-Strike 2', seconds: 754 }]
};

const settings = { theme: 'dark', transitions: true, language: 'ru', scale: 100, tray: false, autostart: false, sort: 'order', onboarded: true };

const profiles = [
  { id: 'p1', name: 'Турнир', entries: [{ game: 'Counter-Strike 2', item: 'Counter-Strike 2' }, { game: 'Counter-Strike 2', item: 'Warmup Server' }, { game: 'Counter-Strike 2', item: 'Voice Config' }] },
  { id: 'p2', name: 'Соло', entries: [{ game: 'Baldur’s Gate 3', item: 'Baldur’s Gate 3' }] }
];

window.launcher = {
  initial: async () => ({
    games,
    stats,
    running,
    settings: { ...settings },
    profiles: profiles.map(p => ({ ...p, entries: p.entries.slice() })),
    theme: settings.theme,
    hasConfig: true,
    version: '3.4.0',
    project: { name: 'Game Launcher', author: 'Magifox163', github: 'https://github.com/chivos38/game-launcher', gitcode: 'https://gitcode.com/Chivos123/game-launcher', githubReleases: 'https://github.com/chivos38/game-launcher/releases/latest', gitcodeReleases: 'https://gitcode.com/Chivos123/game-launcher/releases' },
    configPath: 'C:\\Users\\Player\\AppData\\Roaming\\game-launcher\\config.ini',
    dataDir: 'C:\\Users\\Player\\AppData\\Roaming\\game-launcher'
  }),
  state: async () => ({ games, stats, running, settings: { ...settings }, profiles }),
  launch: async () => ({ ok: true, launched: 2, log: [], running }),
  listRunning: async () => running,
  closeLaunched: async () => ({ ok: true, closed: 2, log: ['[OK] Counter-Strike 2 — закрыто'] }),
  setTheme: async value => { settings.theme = value === 'light' ? 'light' : 'dark'; return { ok: true, settings: { ...settings } }; },
  setTransitions: async value => { settings.transitions = !!value; return { ok: true, settings: { ...settings } }; },
  setLanguage: async value => { settings.language = ['ru', 'en', 'zh'].includes(value) ? value : 'ru'; return { ok: true, settings: { ...settings } }; },
  setScale: async value => { const n = Math.max(80, Math.min(140, Math.round(Number(value) / 5) * 5)); settings.scale = Number.isFinite(n) ? n : 100; return { ok: true, settings: { ...settings } }; },
  setTray: async value => { settings.tray = !!value; return { ok: true, settings: { ...settings } }; },
  setAutostart: async value => { settings.autostart = !!value; return { ok: true, settings: { ...settings } }; },
  setSort: async value => { settings.sort = ['order', 'name', 'time', 'added'].includes(value) ? value : 'order'; return { ok: true, settings: { ...settings } }; },
  moveItem: async (gameName, from, to) => { const g = games.find(x => x.name === gameName); if (!g || from < 0 || from >= g.items.length) return { ok: false, error: 'Пункт не найден' }; const f = Math.max(0, Math.min(g.items.length - 1, Number(to))); const [it] = g.items.splice(from, 1); g.items.splice(f, 0, it); return { ok: true, moved: from !== f, games }; },
  saveProfile: async profile => { const name = String((profile && profile.name) || '').trim(); if (!name) return { ok: false, error: 'Название профиля не может быть пустым' }; const entries = ((profile && profile.entries) || []).slice(); if (!entries.length) return { ok: false, error: 'В профиле нет ни одного пункта' }; let item = profile.id ? profiles.find(p => p.id === profile.id) : null; if (item) { item.name = name; item.entries = entries; } else { item = { id: 'p' + (profiles.length + 1), name, entries }; profiles.push(item); } return { ok: true, id: item.id, profiles }; },
  deleteProfile: async id => { const i = profiles.findIndex(p => p.id === id); if (i < 0) return { ok: false, error: 'Профиль не найден' }; profiles.splice(i, 1); return { ok: true, profiles }; },
  launchProfile: async () => ({ ok: true, launched: 2, log: [], running }),
  onTrayLaunch: () => {},
  addGame: async () => ({ ok: true, games }),
  addItem: async () => ({ ok: true, games }),
  updateGame: async (name, data) => { const g = games.find(x => x.name === name); if (!g) return { ok: false, error: 'Игра не найдена' }; if (typeof data.hidden === 'boolean') g.hidden = data.hidden; return { ok: true, games, stats }; },
  updateItem: async () => ({ ok: true, games }),
  deleteItem: async () => ({ ok: true, games }),
  deleteGame: async () => ({ ok: true, games, stats }),
  importSteam: async names => { let added = 0; let stamp = Date.now(); for (const raw of names || []) { const m = String(raw).match(/^(.*?)\s*\[(\d+)\]$/); if (!m) continue; const name = m[1].trim(); if (games.some(g => g.name.toLowerCase() === name.toLowerCase())) continue; games.push({ name, hours: 0, hidden: false, added: stamp++, sigil: '', items: [{ name, path: 'steam://rungameid/' + m[2], args: '', proc: '', delay: 0, isDefault: true, missing: false }] }); added++; } return { ok: true, added, games }; },
  steamScan: async () => ([{ name: 'Portal 2', appid: '620' }, { name: 'Hades', appid: '1145360' }]),
  runSetup: async () => ({ ok: 5, total: 8, checks: [], games }),
  exportData: async () => ({ ok: true, file: 'C:\\Users\\Player\\Documents\\backup.json', games: 7 }),
  importData: async () => ({ ok: true, games, stats, settings }),
  pickFile: async () => 'C:\\Program Files\\LINE\\LINE.exe',
  pickFiles: async () => ['C:\\Games\\Indie\\Hollow.exe', 'C:\\Games\\Indie\\Tool.exe'],
  importExecutables: async paths => { let added = 0; let stamp = Date.now(); for (const file of paths || []) { const name = String(file).split(/[\\/]/).pop().replace(/\.exe$/i, ''); if (!name || games.some(g => g.name.toLowerCase() === name.toLowerCase())) continue; games.push({ name, hours: 0, hidden: false, added: stamp++, sigil: '', items: [{ name, path: file, args: '', proc: '', delay: 0, isDefault: true, missing: false }] }); added++; } return { ok: true, added, skipped: 0, games }; },
  scanApps: async () => ({ ok: true, apps: [{ id: 'discord', name: 'Discord', path: 'C:\\Users\\Player\\AppData\\Local\\Discord\\app-1.0.9125\\Discord.exe' }, { id: 'telegram', name: 'Telegram', path: 'C:\\Users\\Player\\AppData\\Roaming\\Telegram Desktop\\Telegram.exe' }, { id: 'qq', name: 'QQ', path: 'C:\\Program Files\\Tencent\\QQNT\\QQ.exe' }] }),
  finishWizard: async payload => { const p = payload || {}; let added = 0; let stamp = Date.now(); for (const app of p.apps || []) { if (!app || !app.path || games.some(g => g.name.toLowerCase() === String(app.name).toLowerCase())) continue; games.push({ name: app.name, hours: 0, hidden: false, added: stamp++, sigil: '', items: [{ name: app.name, path: app.path, args: '', proc: '', delay: 0, isDefault: true, missing: false }] }); added++; } const sc = p.shortcuts || {}; const shortcuts = {}; if (sc.desktop) shortcuts.desktop = true; if (sc.startMenu) shortcuts.startMenu = true; if (sc.taskbar) { shortcuts.taskbar = true; shortcuts.taskbarPinned = true; shortcuts.taskbarAlready = false; shortcuts.taskbarResult = 'PINNED'; } settings.autostart = !!p.autostart; settings.onboarded = true; return { ok: true, added, shortcuts, settings: { ...settings }, games }; },
  resetSettings: async () => { Object.assign(settings, { theme: 'dark', transitions: true, language: 'ru', scale: 100, tray: false, autostart: false, sort: 'order', onboarded: false }); return { ok: true, settings: { ...settings } }; },
  openConfigFolder: async () => ({ ok: true }),
  copyText: async () => ({ ok: true }),
  pinTaskbar: async () => ({ ok: true, already: false }),
  openExternal: async url => ({ ok: true, url }),
  lastUpdate: async () => null,
  checkUpdates: async () => ({ ok: true, current: '3.4.0', latest: '3.5.0', update: true, checkedAt: Date.now(), release: { version: '3.5.0', tag: 'v3.5.0', title: 'Game Launcher 3.5.0', notes: '', pageUrl: 'https://github.com/chivos38/game-launcher/releases/tag/v3.5.0', downloadUrl: 'https://github.com/chivos38/game-launcher/releases/download/v3.5.0/GameLauncher-3.5.0-portable.zip', assetName: 'GameLauncher-3.5.0-portable.zip', assetSize: 93000000, source: 'github' } }),
  onUpdateResult: () => {},
  onLog: () => {},
  onRunning: () => {},
  onWindowState: () => {},
  minimize: () => {},
  maximize: () => {},
  close: () => {}
};
