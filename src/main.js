'use strict';

const { app, BrowserWindow, ipcMain, shell, dialog, clipboard, Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn, execFile } = require('child_process');

const config = require('./core/config');
const meta = require('./core/meta');
const updates = require('./core/updates');
const steam = require('./core/steam');
const autodetect = require('./core/autodetect');
const runtime = require('./core/runtime');
const profiles = require('./core/profiles');
const appscan = require('./core/appscan');

const ICON = path.join(__dirname, 'icon.png');
const startHidden = process.argv.includes('--hidden');

let win = null;
let tray = null;
let quitting = false;

/* ------------------------------------------------------------------ */
/* Window                                                              */
/* ------------------------------------------------------------------ */

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 880,
    minWidth: 1100,
    minHeight: 720,
    frame: false,
    show: false,
    icon: ICON,
    backgroundColor: '#0E0F11',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  const debugLog = path.join(app.getPath('temp'), 'game-launcher-debug.log');
  const debug = line => {
    try { fs.appendFileSync(debugLog, `${new Date().toISOString()} ${line}\r\n`, 'utf8'); } catch (_) { /* ignore */ }
  };
  win.webContents.on('console-message', (_event, level, message, line, source) => {
    if (level >= 2) debug(`console[${level}] ${message} (${source}:${line})`);
  });
  win.webContents.on('did-fail-load', (_event, code, description) => {
    debug(`did-fail-load ${code} ${description}`);
  });
  win.webContents.on('did-finish-load', () => debug('did-finish-load'));
  win.webContents.on('render-process-gone', (_event, details) => debug(`render-gone ${JSON.stringify(details)}`));

  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.once('ready-to-show', () => {
    debug('ready-to-show');
    const settings = config.getSettings();
    try { win.webContents.setZoomFactor(settings.scale / 100); } catch (_) { /* ignore */ }
    if (startHidden && settings.tray) return;
    win.show();
    win.focus();
  });

  // With the tray icon enabled, closing the window hides it to the tray.
  win.on('close', event => {
    if (quitting) return;
    if (config.getSettings().tray) {
      event.preventDefault();
      win.hide();
    }
  });

  win.on('maximize', () => send('win-state', true));
  win.on('unmaximize', () => send('win-state', false));
}

app.whenReady().then(() => {
  app.setAppUserModelId('ru.local.gamelauncher');
  Menu.setApplicationMenu(null);
  runtime.setUpdateHandler(payload => send('running-state', payload));
  runtime.start();
  if (config.getSettings().tray) setupTray();
  if (config.getSettings().autostart) applyAutostart(true);
  createWindow();
  setTimeout(() => { runUpdateCheck(true).catch(() => { /* silent on startup */ }); }, 4500);
});

app.on('window-all-closed', () => {
  if (!config.getSettings().tray) app.quit();
});
app.on('before-quit', () => {
  quitting = true;
  runtime.stop();
});
app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

/* ------------------------------------------------------------------ */
/* Tray                                                                */
/* ------------------------------------------------------------------ */

const TRAY_TEXT = {
  ru: { open: 'Открыть лаунчер', hide: 'Скрыть в трей', launch: 'Запустить выбранную игру', quit: 'Выход' },
  en: { open: 'Open launcher', hide: 'Hide to tray', launch: 'Launch selected game', quit: 'Quit' },
  zh: { open: '打开启动器', hide: '隐藏到托盘', launch: '启动所选游戏', quit: '退出' }
};

function trayLabels() {
  return TRAY_TEXT[config.getSettings().language] || TRAY_TEXT.ru;
}

function showWindow() {
  if (!win || win.isDestroyed()) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function refreshTrayMenu() {
  if (!tray) return;
  const l = trayLabels();
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: l.open, click: () => showWindow() },
    { label: l.hide, click: () => { if (win && !win.isDestroyed()) win.hide(); } },
    { type: 'separator' },
    { label: l.launch, click: () => { showWindow(); send('tray-launch'); } },
    { type: 'separator' },
    { label: l.quit, click: () => { quitting = true; app.quit(); } }
  ]));
}

function setupTray() {
  if (tray) { refreshTrayMenu(); return; }
  try {
    const image = nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 });
    tray = new Tray(image);
    tray.setToolTip('Game Launcher');
    refreshTrayMenu();
    tray.on('click', () => {
      if (!win || win.isDestroyed()) return;
      if (win.isVisible() && !win.isMinimized()) win.hide();
      else showWindow();
    });
    tray.on('double-click', showWindow);
  } catch (_) {
    tray = null;
  }
}

function destroyTray() {
  if (!tray) return;
  try { tray.destroy(); } catch (_) { /* ignore */ }
  tray = null;
}

/* ------------------------------------------------------------------ */
/* Autostart                                                           */
/* ------------------------------------------------------------------ */

function applyAutostart(enabled) {
  try {
    // Portable build: the file the user keeps is PORTABLE_EXECUTABLE_FILE,
    // not the unpacked copy in %TEMP% that runs this process.
    const exe = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
    app.setLoginItemSettings({
      openAtLogin: !!enabled,
      path: exe,
      args: enabled ? ['--hidden'] : []
    });
  } catch (_) { /* ignore */ }
}

/* ------------------------------------------------------------------ */
/* Shortcuts (onboarding wizard)                                        */
/* ------------------------------------------------------------------ */

function launcherTarget() {
  const portable = process.env.PORTABLE_EXECUTABLE_FILE;
  if (portable && fs.existsSync(portable)) {
    return { target: portable, args: '', cwd: path.dirname(portable), icon: portable };
  }
  if (app.isPackaged) {
    return { target: process.execPath, args: '', cwd: path.dirname(process.execPath), icon: process.execPath };
  }
  const appDir = path.join(__dirname, '..');
  return { target: process.execPath, args: `"${appDir}"`, cwd: appDir, icon: ICON };
}

function writeLauncherShortcut(lnkPath) {
  if (!lnkPath) return false;
  try {
    fs.mkdirSync(path.dirname(lnkPath), { recursive: true });
    const info = launcherTarget();
    const ok = shell.writeShortcutLink(lnkPath, 'create', {
      target: info.target,
      args: info.args,
      cwd: info.cwd,
      icon: info.icon,
      iconIndex: 0,
      appUserModelId: meta.aumid,
      description: 'Game Launcher'
    });
    return !!(ok && fs.existsSync(lnkPath));
  } catch (_) {
    return false;
  }
}

/* Windows 11 ignores a bare .lnk dropped into User Pinned\TaskBar — the pin
   list lives in HKCU\...\Explorer\Taskband and is read by Explorer at start.
   The helper appends the entry while Explorer is briefly stopped. */
function runTaskbarPin() {
  return new Promise(resolve => {
    const script = path.join(__dirname, 'helpers', 'pin-taskbar.ps1');
    if (!fs.existsSync(script)) { resolve({ ok: false, result: 'ERR:NO_SCRIPT' }); return; }
    const lnk = screenFolders().taskbar;
    if (!fs.existsSync(lnk)) { resolve({ ok: false, result: 'ERR:NO_LNK' }); return; }
    const backup = path.join(app.getPath('userData'), 'taskbar-backup');
    execFile('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
      '-File', script,
      '-LnkPath', lnk,
      '-AppId', meta.aumid,
      '-BackupDir', backup
    ], { windowsHide: true, timeout: 25000 }, (err, stdout) => {
      const out = String(stdout || '').trim().split(/\r?\n/).filter(Boolean).pop() || '';
      const ok = out === 'PINNED' || out === 'ALREADY';
      resolve({ ok, pinned: out === 'PINNED', already: out === 'ALREADY', result: out || (err && err.message) || 'ERR:FAILED' });
    });
  });
}

function screenFolders() {
  const appData = app.getPath('appData');
  let desktop = '';
  try { desktop = app.getPath('desktop'); } catch (_) { desktop = path.join(app.getPath('home'), 'Desktop'); }
  return {
    desktop: path.join(desktop, 'Game Launcher.lnk'),
    startMenu: path.join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Game Launcher.lnk'),
    taskbar: path.join(appData, 'Microsoft', 'Internet Explorer', 'Quick Launch', 'User Pinned', 'TaskBar', 'Game Launcher.lnk')
  };
}

/* ------------------------------------------------------------------ */
/* Data                                                                */
/* ------------------------------------------------------------------ */

function initialState() {
  const games = config.loadGames();
  return {
    games,
    stats: runtime.getStats(),
    running: runtime.runningState(),
    settings: config.getSettings(),
    theme: config.getTheme(),
    profiles: profiles.load(),
    hasConfig: fs.existsSync(config.configPath()),
    version: app.getVersion(),
    project: {
      name: meta.name,
      author: meta.author,
      github: meta.github,
      gitcode: meta.gitcode,
      githubReleases: meta.githubReleases,
      gitcodeReleases: meta.gitcodeReleases
    },
    configPath: config.configPath(),
    dataDir: config.dir(),
    steamPath: steam.steamPath()
  };
}

ipcMain.handle('get-initial', () => initialState());
ipcMain.handle('get-state', () => initialState());

ipcMain.handle('set-theme', (_event, theme) => ({
  ok: true,
  settings: config.saveSettings({ theme: theme === 'light' ? 'light' : 'dark' })
}));

ipcMain.handle('set-transitions', (_event, enabled) => ({
  ok: true,
  settings: config.saveSettings({ transitions: !!enabled })
}));

ipcMain.handle('set-language', (_event, language) => {
  const settings = config.saveSettings({ language: config.LANGS.includes(language) ? language : 'ru' });
  refreshTrayMenu();
  return { ok: true, settings };
});

ipcMain.handle('set-scale', (_event, scale) => {
  const settings = config.saveSettings({ scale });
  if (win && !win.isDestroyed()) {
    try { win.webContents.setZoomFactor(settings.scale / 100); } catch (_) { /* ignore */ }
  }
  return { ok: true, settings };
});

ipcMain.handle('set-tray', (_event, enabled) => {
  const settings = config.saveSettings({ tray: !!enabled });
  if (settings.tray) setupTray();
  else destroyTray();
  return { ok: true, settings };
});

ipcMain.handle('set-autostart', (_event, enabled) => {
  const settings = config.saveSettings({ autostart: !!enabled });
  applyAutostart(settings.autostart);
  return { ok: true, settings };
});

ipcMain.handle('set-sort', (_event, sort) => ({
  ok: true,
  settings: config.saveSettings({ sort })
}));

ipcMain.handle('reset-settings', () => {
  const settings = config.saveSettings({
    theme: 'dark', transitions: true, language: 'ru', scale: 100,
    tray: false, autostart: false, sort: 'order', onboarded: false
  });
  applyAutostart(false);
  destroyTray();
  if (win && !win.isDestroyed()) {
    try { win.webContents.setZoomFactor(1); } catch (_) { /* ignore */ }
  }
  return { ok: true, settings };
});

ipcMain.handle('scan-apps', () => ({ ok: true, apps: appscan.scanApps() }));

ipcMain.handle('import-executables', (_event, paths) => {
  const list = Array.isArray(paths) ? paths : [];
  let added = 0;
  let skipped = 0;
  for (const raw of list) {
    const file = String(raw || '').trim();
    if (!file || !fs.existsSync(file)) { skipped++; continue; }
    const base = path.basename(file, path.extname(file)).trim();
    if (!base) { skipped++; continue; }
    let games = config.loadGames();
    if (games.some(g => (g.items || []).some(it => String(it.path || '').toLowerCase() === file.toLowerCase()))) { skipped++; continue; }
    let name = base;
    let n = 2;
    while (games.some(g => g.name.toLowerCase() === name.toLowerCase())) name = `${base} (${n++})`;
    const result = config.addGame({ name, itemName: name, path: file, args: '', isDefault: true });
    if (result && result.ok) added++; else skipped++;
  }
  return { ok: true, added, skipped, games: config.loadGames() };
});

ipcMain.handle('wizard-finish', async (_event, payload) => {
  const data = payload || {};
  const apps = Array.isArray(data.apps) ? data.apps : [];
  let added = 0;
  for (const raw of apps) {
    const file = String((raw && raw.path) || '').trim();
    const name = String((raw && raw.name) || '').trim() || (file ? path.basename(file, path.extname(file)) : '');
    if (!file || !name || !fs.existsSync(file)) continue;
    const games = config.loadGames();
    if (games.some(g => g.name.toLowerCase() === name.toLowerCase())) continue;
    if (games.some(g => (g.items || []).some(it => String(it.path || '').toLowerCase() === file.toLowerCase()))) continue;
    const result = config.addGame({ name, itemName: name, path: file, args: '', isDefault: true });
    if (result && result.ok) added++;
  }

  const options = data.shortcuts || {};
  const lnks = screenFolders();
  const shortcuts = {};
  if (options.desktop) shortcuts.desktop = writeLauncherShortcut(lnks.desktop);
  if (options.startMenu) shortcuts.startMenu = writeLauncherShortcut(lnks.startMenu);
  if (options.taskbar) {
    shortcuts.taskbar = writeLauncherShortcut(lnks.taskbar);
    if (shortcuts.taskbar) {
      const pin = await runTaskbarPin();
      shortcuts.taskbarPinned = !!pin.ok;
      shortcuts.taskbarAlready = !!pin.already;
      shortcuts.taskbarResult = pin.result;
    } else {
      shortcuts.taskbarPinned = false;
      shortcuts.taskbarResult = 'ERR:WRITE_FAILED';
    }
  }

  const autostart = !!data.autostart;
  const settings = config.saveSettings({ autostart, onboarded: true });
  applyAutostart(autostart);
  refreshTrayMenu();
  return { ok: true, added, shortcuts, settings, games: config.loadGames() };
});

ipcMain.handle('pin-taskbar', async () => {
  const lnk = screenFolders().taskbar;
  const written = writeLauncherShortcut(lnk);
  if (!written) return { ok: false, result: 'ERR:WRITE_FAILED' };
  const pin = await runTaskbarPin();
  return { ok: pin.ok, result: pin.result, already: !!pin.already };
});

ipcMain.handle('open-external', async (_event, url) => {
  const target = String(url || '').trim();
  if (!/^https:\/\//i.test(target)) return { ok: false };
  try {
    await shell.openExternal(target);
    return { ok: true };
  } catch (_) {
    return { ok: false };
  }
});

let lastUpdateResult = null;
async function runUpdateCheck(notify) {
  const result = await updates.checkForUpdates(app.getVersion());
  lastUpdateResult = result;
  if (notify && result && win && !win.isDestroyed()) {
    try { win.webContents.send('update-result', result); } catch (_) { /* ignore */ }
  }
  return result;
}

ipcMain.handle('check-updates', async () => runUpdateCheck(false));
ipcMain.handle('get-last-update', () => lastUpdateResult);

ipcMain.handle('copy-text', (_event, text) => {
  clipboard.writeText(String(text == null ? '' : text));
  return { ok: true };
});

/* ------------------------------------------------------------------ */
/* Launching                                                           */
/* ------------------------------------------------------------------ */

const PROTOCOL = /^[a-z][a-z0-9+.-]*:\/\//i;

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function exeNameOf(target) {
  if (!target) return '';
  return path.basename(String(target)).toLowerCase();
}

// Which Windows processes should be expected after this item starts.
function expectedProcesses(item) {
  const names = [];
  if (item.proc) names.push(`${String(item.proc).replace(/\.exe$/i, '')}.exe`);

  if (PROTOCOL.test(item.path)) {
    const appid = steam.appIdFromUrl(item.path);
    if (appid) names.push(...steam.processNames(appid));
  } else {
    names.push(exeNameOf(item.path));
  }

  return [...new Set(names.map(n => String(n).toLowerCase()).filter(Boolean))];
}

function emitLog(log, line) {
  log.push(line);
  config.appendLog(line);
  send('launch-log', line);
}

// Start a process and wait for the first real outcome: spawned or failed.
function spawnDirect(target, item) {
  return new Promise(resolve => {
    const args = item.args ? item.args.split(/\s+/).filter(Boolean) : [];
    const script = /\.(bat|cmd)$/i.test(target);
    let child;
    try {
      child = script
        ? spawn('cmd.exe', ['/c', target, ...args], {
          cwd: path.dirname(target),
          detached: false,
          windowsHide: false
        })
        : spawn(target, args, {
          cwd: path.dirname(target),
          detached: false,
          windowsHide: false
        });
    } catch (err) {
      resolve({ error: err });
      return;
    }
    let settled = false;
    const settle = value => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    child.once('spawn', () => settle({ child, pid: child.pid }));
    child.once('error', err => settle({ error: err }));
  });
}

function psQuote(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

// Re-launch through the UAC prompt. Executables whose manifest requires
// elevation (anti-cheat protected games) fail a plain spawn with EACCES;
// Windows reports ERROR_ELEVATION_REQUIRED as EACCES. Exits 0 once the user
// confirms and the process is created.
function runElevated(exePath, args, cwd) {
  return new Promise(resolve => {
    const parts = [`Start-Process -FilePath ${psQuote(exePath)}`];
    if (args) parts.push(`-ArgumentList ${psQuote(args)}`);
    if (cwd) parts.push(`-WorkingDirectory ${psQuote(cwd)}`);
    parts.push('-Verb RunAs');
    const script = parts.join(' ');

    let stderr = '';
    let child;
    try {
      child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
        windowsHide: true,
        stdio: ['ignore', 'ignore', 'pipe']
      });
    } catch (err) {
      resolve({ ok: false, error: err.message });
      return;
    }
    child.stderr.on('data', chunk => {
      if (stderr.length < 4000) stderr += chunk.toString();
    });
    const timer = setTimeout(() => {
      try { child.kill(); } catch (_) { /* ignore */ }
    }, 240000);
    child.once('error', err => {
      clearTimeout(timer);
      resolve({ ok: false, error: err.message });
    });
    child.once('close', code => {
      clearTimeout(timer);
      if (code === 0) { resolve({ ok: true }); return; }
      const lines = stderr.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
      resolve({ ok: false, error: (lines[lines.length - 1] || 'запрос прав отклонён').slice(0, 160) });
    });
  });
}

async function launchItem(game, item, log) {
  const exeNames = expectedProcesses(item);

  if (PROTOCOL.test(item.path)) {
    await shell.openExternal(item.path);
    emitLog(log, `[OK] ${item.name}`);
    if (/^steam:\/\//i.test(item.path) || exeNames.length) {
      runtime.startSession({ game: game.name, itemName: item.name, pid: null, exeNames });
    } else {
      emitLog(log, `[—] ${item.name}: процесс не определён — закрытие через лаунчер недоступно`);
    }
    return true;
  }

  if (config.isFilePath(item.path) && !config.existsFile(item.path)) {
    throw new Error('файл не найден по указанному пути');
  }

  const started = await spawnDirect(item.path, item);
  if (!started.error) {
    emitLog(log, `[OK] ${item.name}`);
    runtime.startSession({ game: game.name, itemName: item.name, pid: started.pid, exeNames });
    return true;
  }

  const code = started.error.code;
  if (code !== 'EACCES' && code !== 'EPERM') throw started.error;

  emitLog(log, `[!] ${item.name}: нужны права администратора — подтвердите запрос UAC`);
  const elevated = await runElevated(item.path, item.args || '', path.dirname(item.path));
  if (!elevated.ok) {
    throw new Error(`запуск от администратора не выполнен (${elevated.error})`);
  }
  emitLog(log, `[OK] ${item.name} — от администратора`);
  if (exeNames.length) {
    runtime.startSession({ game: game.name, itemName: item.name, pid: null, exeNames });
  } else {
    emitLog(log, `[—] ${item.name}: процесс не определён — закрытие через лаунчер недоступно`);
  }
  return true;
}

async function runSequence(entries, log) {
  let launched = 0;
  let position = 0;

  for (const entry of entries) {
    const { game, item } = entry;
    if (position > 0 && item.delay > 0) {
      for (let left = item.delay; left > 0; left--) {
        const line = `Ожидание ${left} с перед «${item.name}»…`;
        log.push(line);
        send('launch-log', line);
        await wait(1000);
      }
    }
    position++;

    try {
      if (await launchItem(game, item, log)) launched++;
    } catch (err) {
      emitLog(log, `[ERR] ${item.name}: ${err.message}`);
    }
  }
  return launched;
}

ipcMain.handle('launch', async (_event, payload) => {
  const { game: gameName, indices } = payload || {};
  const games = config.loadGames();
  const game = games.find(g => g.name === gameName);
  const log = [];

  if (!game) {
    log.push('[ERR] Игра не найдена в конфиге');
    return { ok: false, launched: 0, log };
  }

  const entries = (indices || [])
    .map(index => ({ game, item: game.items[index] }))
    .filter(entry => entry.item);
  const launched = await runSequence(entries, log);

  if (!launched) {
    const line = 'Ничего не запущено — отметь хотя бы один пункт.';
    log.push(line);
    send('launch-log', line);
  }

  return { ok: launched > 0, log, launched, running: runtime.runningState() };
});

ipcMain.handle('launch-profile', async (_event, id) => {
  const profile = profiles.load().find(p => p.id === id);
  const log = [];
  if (!profile) {
    log.push('[ERR] Профиль не найден');
    return { ok: false, launched: 0, log };
  }

  const games = config.loadGames();
  const entries = [];
  for (const entry of profile.entries) {
    const game = games.find(g => g.name === entry.game);
    const item = game ? game.items.find(it => it.name === entry.item) : null;
    if (!game || !item) {
      const line = `[—] ${entry.game} · ${entry.item}: пункт не найден в конфиге`;
      log.push(line);
      send('launch-log', line);
      continue;
    }
    entries.push({ game, item });
  }

  const launched = await runSequence(entries, log);
  if (!launched) {
    const line = 'В профиле нечего запускать — проверьте пункты.';
    log.push(line);
    send('launch-log', line);
  }
  return { ok: launched > 0, launched, log, running: runtime.runningState() };
});

ipcMain.handle('list-running', () => runtime.listRunning());
ipcMain.handle('close-launched', (_event, ids) => runtime.closeSessions(ids));
ipcMain.handle('running-now', () => runtime.runningState());

/* ------------------------------------------------------------------ */
/* Configuration editing                                               */
/* ------------------------------------------------------------------ */

ipcMain.handle('add-game', (_event, data) => config.addGame(data));
ipcMain.handle('add-item', (_event, data) => config.addItem(data));

ipcMain.handle('update-game', (_event, payload) => {
  const { name, data } = payload || {};
  const result = config.updateGame(name, data || {});
  if (result.ok && result.renamed) {
    runtime.renameGame(result.renamed.from, result.renamed.to);
    profiles.renameGame(result.renamed.from, result.renamed.to);
  }
  return { ...result, stats: runtime.getStats() };
});

ipcMain.handle('delete-game', (_event, name) => {
  const result = config.deleteGame(name);
  if (result.ok) runtime.forgetGame(name);
  return { ...result, stats: runtime.getStats() };
});

ipcMain.handle('update-item', (_event, payload) => {
  const { game, index, data } = payload || {};
  return config.updateItem(game, Number(index), data || {});
});

ipcMain.handle('delete-item', (_event, payload) => {
  const { game, index } = payload || {};
  return config.deleteItem(game, Number(index));
});

ipcMain.handle('move-item', (_event, payload) => {
  const { game, from, to } = payload || {};
  return config.moveItem(game, Number(from), Number(to));
});

ipcMain.handle('save-profile', (_event, profile) => profiles.saveProfile(profile));
ipcMain.handle('delete-profile', (_event, id) => profiles.deleteProfile(id));

ipcMain.handle('import-steam', (_event, names) => config.importSteam(names));
ipcMain.handle('steam-scan', () => steam.scan());
ipcMain.handle('run-setup', () => autodetect.runSetup());

const DIALOG_TEXT = {
  ru: {
    pickTitle: 'Выберите программу',
    pickManyTitle: 'Выберите игры — можно несколько сразу',
    pickFilter: 'Программа (*.exe, *.bat, *.cmd)',
    pickAll: 'Все файлы',
    exportTitle: 'Экспорт данных лаунчера',
    backup: 'Резервная копия (*.json)',
    importTitle: 'Импорт данных лаунчера'
  },
  en: {
    pickTitle: 'Choose a program',
    pickManyTitle: 'Choose games — multiple allowed',
    pickFilter: 'Program (*.exe, *.bat, *.cmd)',
    pickAll: 'All files',
    exportTitle: 'Export launcher data',
    backup: 'Backup (*.json)',
    importTitle: 'Import launcher data'
  },
  zh: {
    pickTitle: '选择程序',
    pickManyTitle: '选择游戏（可多选）',
    pickFilter: '程序 (*.exe, *.bat, *.cmd)',
    pickAll: '所有文件',
    exportTitle: '导出启动器数据',
    backup: '备份 (*.json)',
    importTitle: '导入启动器数据'
  }
};

function dialogText() {
  return DIALOG_TEXT[config.getSettings().language] || DIALOG_TEXT.ru;
}

ipcMain.handle('pick-file', async () => {
  const t = dialogText();
  const result = await dialog.showOpenDialog(win, {
    title: t.pickTitle,
    properties: ['openFile'],
    filters: [
      { name: t.pickFilter, extensions: ['exe', 'bat', 'cmd', 'lnk'] },
      { name: t.pickAll, extensions: ['*'] }
    ]
  });
  return result.canceled ? '' : result.filePaths[0];
});

ipcMain.handle('pick-files', async () => {
  const t = dialogText();
  const result = await dialog.showOpenDialog(win, {
    title: t.pickManyTitle,
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: t.pickFilter, extensions: ['exe', 'bat', 'cmd', 'lnk'] },
      { name: t.pickAll, extensions: ['*'] }
    ]
  });
  return result.canceled ? [] : result.filePaths;
});

ipcMain.handle('open-config-folder', () => {
  shell.showItemInFolder(config.configPath());
  return { ok: true };
});

/* ------------------------------------------------------------------ */
/* Export / import                                                     */
/* ------------------------------------------------------------------ */

function stamp() {
  const now = new Date();
  const p = n => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}`;
}

function cleanGames(games) {
  return games.map(game => ({
    name: game.name,
    hours: game.hours || 0,
    sigil: game.sigil || '',
    hidden: !!game.hidden,
    added: game.added || 0,
    items: (game.items || []).map(item => ({
      name: item.name,
      path: item.path,
      args: item.args || '',
      proc: item.proc || '',
      delay: item.delay || 0,
      isDefault: !!item.isDefault
    }))
  }));
}

ipcMain.handle('export-data', async () => {
  const t = dialogText();
  const result = await dialog.showSaveDialog(win, {
    title: t.exportTitle,
    defaultPath: path.join(app.getPath('documents'), `game-launcher-backup-${stamp()}.json`),
    filters: [{ name: t.backup, extensions: ['json'] }]
  });
  if (result.canceled || !result.filePath) return { ok: false, canceled: true };

  const payload = {
    app: 'GameLauncher',
    schema: 2,
    exportedAt: new Date().toISOString(),
    version: app.getVersion(),
    games: cleanGames(config.loadGames()),
    profiles: profiles.load(),
    stats: runtime.getStats(),
    settings: config.getSettings()
  };
  try {
    fs.writeFileSync(result.filePath, JSON.stringify(payload, null, 2), 'utf8');
  } catch (err) {
    return { ok: false, error: 'Не удалось записать конфиг: {message}', errorVars: { message: err.message } };
  }
  config.appendLog(`[OK] экспорт данных: ${result.filePath}`);
  return { ok: true, file: result.filePath, games: payload.games.length };
});

ipcMain.handle('import-data', async () => {
  const t = dialogText();
  const result = await dialog.showOpenDialog(win, {
    title: t.importTitle,
    properties: ['openFile'],
    filters: [{ name: t.backup, extensions: ['json'] }]
  });
  if (result.canceled || !result.filePaths.length) return { ok: false, canceled: true };

  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(result.filePaths[0], 'utf8'));
  } catch (err) {
    return { ok: false, error: 'Файл не является корректным JSON' };
  }

  if (!parsed || !Array.isArray(parsed.games)) {
    return { ok: false, error: 'В файле нет списка игр' };
  }

  const games = [];
  let fallbackAdded = Date.now();
  for (const raw of parsed.games) {
    if (!raw || typeof raw.name !== 'string' || !raw.name.trim()) continue;
    const items = (Array.isArray(raw.items) ? raw.items : [])
      .filter(item => item && typeof item.path === 'string' && item.path.trim())
      .map(item => ({
        name: String(item.name || raw.name).trim(),
        path: String(item.path).trim(),
        args: String(item.args || '').trim(),
        proc: String(item.proc || '').trim(),
        delay: Math.max(0, parseInt(item.delay, 10) || 0),
        isDefault: !!item.isDefault
      }));
    games.push({
      name: String(raw.name).trim(),
      hours: config.clampHours(raw.hours),
      sigil: config.SIGIL_RE.test(String(raw.sigil || '')) ? String(raw.sigil) : '',
      hidden: !!raw.hidden,
      added: Number.isFinite(Number(raw.added)) && Number(raw.added) > 0 ? Number(raw.added) : fallbackAdded++,
      items
    });
  }

  if (!games.length) return { ok: false, error: 'В файле нет ни одной игры' };

  try {
    if (fs.existsSync(config.configPath())) {
      fs.copyFileSync(config.configPath(), path.join(config.dir(), `config.backup-${stamp()}.ini`));
    }
    config.saveGames(games);
  } catch (err) {
    return { ok: false, error: 'Не удалось записать конфиг: {message}', errorVars: { message: err.message } };
  }

  if (parsed.stats) runtime.setStats(parsed.stats);
  if (Array.isArray(parsed.profiles)) profiles.setProfiles(parsed.profiles);
  if (parsed.settings) {
    const incoming = parsed.settings;
    const current = config.getSettings();
    config.saveSettings({
      theme: incoming.theme === 'light' ? 'light' : 'dark',
      transitions: incoming.transitions !== false,
      language: config.LANGS.includes(incoming.language) ? incoming.language : current.language,
      scale: incoming.scale,
      sort: incoming.sort,
      tray: current.tray,
      autostart: current.autostart
    });
  }
  refreshTrayMenu();

  config.appendLog(`[OK] импорт данных: ${result.filePaths[0]}`);
  return {
    ok: true,
    file: result.filePaths[0],
    games: config.loadGames(),
    profiles: profiles.load(),
    stats: runtime.getStats(),
    settings: config.getSettings()
  };
});

/* ------------------------------------------------------------------ */
/* Custom frameless window controls                                    */
/* ------------------------------------------------------------------ */

ipcMain.on('win-min', () => { if (win) win.minimize(); });
ipcMain.on('win-max', () => {
  if (!win) return;
  if (win.isMaximized()) win.unmaximize();
  else win.maximize();
});
ipcMain.on('win-close', () => {
  if (!win) return;
  if (config.getSettings().tray) win.hide();
  else win.close();
});
