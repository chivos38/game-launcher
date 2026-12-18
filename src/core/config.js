'use strict';

const fs = require('fs');
const path = require('path');
const { app } = require('electron');

const KNOWN = ['BG3', 'CS2', 'Fortnite', 'Genshin'];
const SIGIL_RE = /^[01]{49}$/;

function dir() {
  return app.getPath('userData');
}
function configPath() {
  return path.join(dir(), 'config.ini');
}
function settingsPath() {
  return path.join(dir(), 'settings.ini');
}
function themePath() {
  // legacy file from 3.0/3.1 — read only, for migration
  return path.join(dir(), 'theme.ini');
}
function statsPath() {
  return path.join(dir(), 'stats.json');
}
function sessionPath() {
  return path.join(dir(), 'session.json');
}
function profilesPath() {
  return path.join(dir(), 'profiles.json');
}
function reportPath() {
  return path.join(dir(), 'setup_report.txt');
}
function logPath() {
  return path.join(dir(), 'launcher.log');
}

function ensureDir() {
  try { fs.mkdirSync(dir(), { recursive: true }); } catch (_) { /* ignore */ }
}

// One-time import of the config created by the old .ps1 launcher.
function migrate() {
  ensureDir();
  if (fs.existsSync(configPath())) return;
  const exeDir = path.dirname(process.execPath);
  const candidates = [
    path.join(exeDir, '_app', 'config.ini'),
    path.join(exeDir, 'launcher-main 2.2.1', '_app', 'config.ini'),
    path.join(__dirname, '..', '..', '..', 'launcher-main 2.2.1', '_app', 'config.ini')
  ];
  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) {
        fs.copyFileSync(c, configPath());
        return;
      }
    } catch (_) { /* ignore */ }
  }
}

function parseIni(text) {
  const sections = new Map();
  let current = null;
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith(';') || line.startsWith('#')) continue;
    const sec = line.match(/^\[(.+)\]$/);
    if (sec) {
      current = { name: sec[1], entries: new Map() };
      sections.set(sec[1], current);
      continue;
    }
    const kv = line.match(/^([^=]+)=(.*)$/);
    if (current && kv) current.entries.set(kv[1].trim(), kv[2].trim());
  }
  return sections;
}

function parseFlat(text) {
  const map = new Map();
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith(';') || line.startsWith('#')) continue;
    const kv = line.match(/^([^=]+)=(.*)$/);
    if (kv) map.set(kv[1].trim(), kv[2].trim());
  }
  return map;
}

function clampHours(value) {
  const n = Number(String(value == null ? 0 : value).replace(',', '.'));
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(Math.min(n, 100000) * 10) / 10;
}

function isFilePath(target) {
  if (!target) return false;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(target)) return false;
  return /^[a-zA-Z]:[\\/]/.test(target) || target.startsWith('\\\\');
}

function existsFile(target) {
  try { return fs.existsSync(target); } catch (_) { return false; }
}

function loadGames() {
  migrate();
  const text = fs.existsSync(configPath()) ? fs.readFileSync(configPath(), 'utf8') : '';
  const sections = parseIni(text);

  const games = [];
  for (const [sectionName, section] of sections) {
    if (/^(launcher|settings|general)$/i.test(sectionName)) continue;
    const e = section.entries;
    const items = [];
    let i = 1;
    while (e.has(`${i}Name`) && e.has(`${i}Path`)) {
      const def = String(e.get(`${i}Default`) || '').toLowerCase();
      const delay = parseInt(e.get(`${i}Delay`) || '0', 10);
      const target = e.get(`${i}Path`);
      items.push({
        name: e.get(`${i}Name`),
        path: target,
        args: e.get(`${i}Args`) || '',
        proc: e.get(`${i}Proc`) || '',
        delay: Number.isFinite(delay) && delay > 0 ? delay : 0,
        isDefault: def === '1' || def === 'true',
        missing: isFilePath(target) ? !existsFile(target) : false
      });
      i++;
    }

    const sigil = String(e.get('Sigil') || '').trim();
    const added = parseInt(e.get('Added') || '0', 10);
    const hidden = /^(1|true|yes)$/i.test(String(e.get('Hidden') || ''));
    games.push({
      name: sectionName,
      hours: clampHours(e.get('Hours')),
      sigil: SIGIL_RE.test(sigil) ? sigil : '',
      hidden,
      added: Number.isFinite(added) && added > 0 ? added : 0,
      items
    });
  }
  return games;
}

function saveGames(games) {
  ensureDir();
  const flat = s => String(s == null ? '' : s).replace(/[\r\n]+/g, ' ');
  const lines = [];
  for (const g of games) {
    lines.push(`[${flat(g.name)}]`);
    if (g.hours > 0) lines.push(`Hours=${clampHours(g.hours)}`);
    if (g.sigil && SIGIL_RE.test(g.sigil)) lines.push(`Sigil=${g.sigil}`);
    if (g.hidden) lines.push('Hidden=1');
    if (g.added > 0) lines.push(`Added=${Math.max(0, Math.round(Number(g.added) || 0))}`);
    (g.items || []).forEach((it, idx) => {
      const n = idx + 1;
      lines.push(`${n}Name=${flat(it.name)}`);
      lines.push(`${n}Path=${flat(it.path)}`);
      if (it.args) lines.push(`${n}Args=${flat(it.args)}`);
      if (it.proc) lines.push(`${n}Proc=${flat(it.proc)}`);
      if (it.delay) lines.push(`${n}Delay=${Math.max(0, parseInt(it.delay, 10) || 0)}`);
      lines.push(`${n}Default=${it.isDefault ? '1' : '0'}`);
    });
    lines.push('');
  }
  fs.writeFileSync(configPath(), lines.join('\r\n'), 'utf8');
}

function addGame(data) {
  const games = loadGames();
  const name = String(data.name || '').trim();
  if (!name) return { ok: false, error: 'Название не может быть пустым' };
  if (games.some(g => g.name.toLowerCase() === name.toLowerCase())) {
    return { ok: false, error: 'Такая игра уже есть' };
  }
  games.push({
    name,
    hours: clampHours(data.hours),
    sigil: '',
    hidden: false,
    added: Date.now(),
    items: [{
      name: String(data.itemName || '').trim() || name,
      path: String(data.path || '').trim(),
      args: data.args || '',
      proc: data.proc || '',
      delay: 0,
      isDefault: data.isDefault !== false
    }]
  });
  saveGames(games);
  return { ok: true, games: loadGames() };
}

function addItem(data) {
  const games = loadGames();
  const game = games.find(g => g.name === data.game);
  if (!game) return { ok: false, error: 'Игра не найдена' };
  const name = String(data.name || '').trim();
  const target = String(data.path || '').trim();
  if (!name || !target) return { ok: false, error: 'Нужны название и путь' };
  const delay = parseInt(data.delay, 10);
  game.items.push({
    name,
    path: target,
    args: data.args || '',
    proc: data.proc || '',
    delay: Number.isFinite(delay) && delay > 0 ? delay : 0,
    isDefault: !!data.isDefault
  });
  saveGames(games);
  return { ok: true, games: loadGames() };
}

function updateGame(oldName, data) {
  const games = loadGames();
  const game = games.find(g => g.name === oldName);
  if (!game) return { ok: false, error: 'Игра не найдена' };

  const name = String(data.name == null ? game.name : data.name).trim();
  if (!name) return { ok: false, error: 'Название не может быть пустым' };
  if (name !== oldName && games.some(g => g.name.toLowerCase() === name.toLowerCase())) {
    return { ok: false, error: 'Игра с таким названием уже есть' };
  }

  const renamed = name !== oldName ? { from: oldName, to: name } : null;
  game.name = name;
  game.hours = clampHours(data.hours == null ? game.hours : data.hours);
  if (typeof data.sigil === 'string') {
    game.sigil = SIGIL_RE.test(data.sigil.trim()) ? data.sigil.trim() : '';
  }
  if (typeof data.hidden === 'boolean') game.hidden = data.hidden;
  saveGames(games);
  return { ok: true, renamed, games: loadGames() };
}

function deleteGame(name) {
  const games = loadGames();
  if (!games.some(g => g.name === name)) return { ok: false, error: 'Игра не найдена' };
  saveGames(games.filter(g => g.name !== name));
  return { ok: true, games: loadGames() };
}

function updateItem(gameName, index, data) {
  const games = loadGames();
  const game = games.find(g => g.name === gameName);
  if (!game) return { ok: false, error: 'Игра не найдена' };
  const item = game.items[index];
  if (!item) return { ok: false, error: 'Пункт не найден' };

  const name = String(data.name == null ? item.name : data.name).trim();
  const target = String(data.path == null ? item.path : data.path).trim();
  if (!name) return { ok: false, error: 'Название пункта не может быть пустым' };
  if (!target) return { ok: false, error: 'Путь не может быть пустым' };
  const delay = parseInt(data.delay, 10);

  item.name = name;
  item.path = target;
  item.args = String(data.args == null ? item.args : data.args).trim();
  item.proc = String(data.proc == null ? item.proc : data.proc).trim();
  item.delay = Number.isFinite(delay) && delay > 0 ? delay : 0;
  if (typeof data.isDefault === 'boolean') item.isDefault = data.isDefault;

  saveGames(games);
  return { ok: true, games: loadGames() };
}

function deleteItem(gameName, index) {
  const games = loadGames();
  const game = games.find(g => g.name === gameName);
  if (!game) return { ok: false, error: 'Игра не найдена' };
  if (index < 0 || index >= game.items.length) return { ok: false, error: 'Пункт не найден' };
  game.items.splice(index, 1);
  saveGames(games);
  return { ok: true, games: loadGames() };
}

// Launch order — move one item to another position (drag & drop in the chain).
function moveItem(gameName, from, to) {
  const games = loadGames();
  const game = games.find(g => g.name === gameName);
  if (!game) return { ok: false, error: 'Игра не найдена' };
  const total = game.items.length;
  const a = Number(from);
  const b = Number(to);
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0 || a >= total || b >= total) {
    return { ok: false, error: 'Пункт не найден' };
  }
  if (a === b) return { ok: true, games: loadGames(), moved: false };
  const [item] = game.items.splice(a, 1);
  game.items.splice(b, 0, item);
  saveGames(games);
  return { ok: true, moved: true, games: loadGames() };
}

function importSteam(names) {
  const games = loadGames();
  let added = 0;
  let stamp = Date.now();
  for (const n of names) {
    const m = String(n).match(/^(.*?)\s*\[(\d+)\]$/);
    if (!m) continue;
    const name = m[1].trim();
    const appid = m[2];
    if (!name || games.some(g => g.name.toLowerCase() === name.toLowerCase())) continue;
    games.push({
      name,
      hours: 0,
      sigil: '',
      hidden: false,
      added: stamp++,
      items: [{ name, path: `steam://rungameid/${appid}`, args: '', proc: '', delay: 0, isDefault: true }]
    });
    added++;
  }
  saveGames(games);
  return { ok: true, added, games: loadGames() };
}

/* ------------------------------------------------------------------ */
/* settings — plain key/value file                                     */
/* ------------------------------------------------------------------ */

const LANGS = ['ru', 'en', 'zh'];
const SORTS = ['order', 'name', 'time', 'added'];

function clampScale(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 100;
  return Math.max(80, Math.min(140, Math.round(n / 5) * 5));
}

function getSettings() {
  ensureDir();
  const result = {
    theme: 'dark',
    transitions: true,
    language: 'ru',
    scale: 100,
    tray: false,
    autostart: false,
    sort: 'order',
    onboarded: false
  };
  try {
    if (fs.existsSync(settingsPath())) {
      const map = parseFlat(fs.readFileSync(settingsPath(), 'utf8'));
      if (map.has('Theme')) result.theme = /light/i.test(map.get('Theme')) ? 'light' : 'dark';
      if (map.has('Transitions')) result.transitions = !/^(0|false|off|no)$/i.test(map.get('Transitions'));
      if (map.has('Language')) {
        const lang = map.get('Language').toLowerCase();
        result.language = LANGS.includes(lang) ? lang : 'ru';
      }
      if (map.has('Scale')) result.scale = clampScale(map.get('Scale'));
      if (map.has('Tray')) result.tray = /^(1|true|on|yes)$/i.test(map.get('Tray'));
      if (map.has('Autostart')) result.autostart = /^(1|true|on|yes)$/i.test(map.get('Autostart'));
      if (map.has('Sort')) {
        const sort = map.get('Sort').toLowerCase();
        result.sort = SORTS.includes(sort) ? sort : 'order';
      }
      if (map.has('Onboarded')) result.onboarded = /^(1|true|on|yes)$/i.test(map.get('Onboarded'));
      return result;
    }
    if (fs.existsSync(themePath())) {
      result.theme = /dark/i.test(fs.readFileSync(themePath(), 'utf8')) ? 'dark' : 'light';
    }
  } catch (_) { /* ignore */ }
  return result;
}

function saveSettings(patch) {
  ensureDir();
  const current = getSettings();
  const p = patch || {};
  const next = {
    theme: p.theme === 'light' || p.theme === 'dark' ? p.theme : current.theme,
    transitions: p.transitions == null ? current.transitions : !!p.transitions,
    language: LANGS.includes(p.language) ? p.language : current.language,
    scale: p.scale == null ? current.scale : clampScale(p.scale),
    tray: p.tray == null ? current.tray : !!p.tray,
    autostart: p.autostart == null ? current.autostart : !!p.autostart,
    sort: SORTS.includes(p.sort) ? p.sort : current.sort,
    onboarded: p.onboarded == null ? current.onboarded : !!p.onboarded
  };
  try {
    fs.writeFileSync(
      settingsPath(),
      `Theme=${next.theme}\r\nTransitions=${next.transitions ? '1' : '0'}\r\n`
      + `Language=${next.language}\r\nScale=${next.scale}\r\n`
      + `Tray=${next.tray ? '1' : '0'}\r\nAutostart=${next.autostart ? '1' : '0'}\r\n`
      + `Sort=${next.sort}\r\nOnboarded=${next.onboarded ? '1' : '0'}\r\n`,
      'utf8'
    );
  } catch (_) { /* ignore */ }
  return next;
}

function getTheme() {
  return getSettings().theme;
}

function setTheme(value) {
  return saveSettings({ theme: value === 'light' ? 'light' : 'dark' });
}

function appendLog(line) {
  ensureDir();
  const stamp = new Date().toISOString().replace('T', ' ').slice(0, 19);
  try { fs.appendFileSync(logPath(), `[${stamp}] ${line}\r\n`, 'utf8'); } catch (_) { /* ignore */ }
}

function writeReport(lines) {
  ensureDir();
  try { fs.writeFileSync(reportPath(), lines.join('\r\n'), 'utf8'); } catch (_) { /* ignore */ }
}

module.exports = {
  KNOWN, SIGIL_RE, LANGS, SORTS, dir, configPath, settingsPath, themePath, statsPath, sessionPath,
  reportPath, logPath, profilesPath, ensureDir, isFilePath, existsFile,
  loadGames, saveGames, addGame, addItem, updateGame, deleteGame, updateItem, deleteItem, moveItem,
  importSteam, getSettings, saveSettings, getTheme, setTheme, appendLog, writeReport,
  clampHours, clampScale
};
