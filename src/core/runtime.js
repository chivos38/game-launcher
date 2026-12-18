'use strict';

/* Process + playtime supervision.
   Everything the launcher starts is tracked by pid, and — for steam:// items —
   by executable name, because Steam starts the game as its own child process. */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const config = require('./config');

const TICK_MS = 4000;
const PENDING_TIMEOUT = 120000;   // steam may take a while to spawn the game
const SESSION_MAX_AGE = 7 * 24 * 3600 * 1000;

let sessions = [];
let gameLast = new Map();
let stats = { games: {} };
let timer = null;
let saveTimer = null;
let statsDirty = false;
let procCache = { at: 0, map: new Map(), pids: new Set() };
let lastStateKey = '';
let onUpdate = () => {};
let closing = false;

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function readJson(file, fallback) {
  try {
    const text = fs.readFileSync(file, 'utf8');
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch (_) {
    return fallback;
  }
}

function writeJson(file, data) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
  } catch (_) { /* ignore */ }
}

/* ------------------------------------------------------------------ */
/* process table                                                       */
/* ------------------------------------------------------------------ */

function snapshot(force) {
  const now = Date.now();
  if (!force && now - procCache.at < 1200) return procCache;

  const map = new Map();
  const pids = new Set();
  try {
    const out = execFileSync('tasklist', ['/FO', 'CSV', '/NH'], {
      encoding: 'utf8',
      windowsHide: true,
      timeout: 8000,
      maxBuffer: 8 * 1024 * 1024
    });
    for (const line of String(out).split(/\r?\n/)) {
      const m = line.match(/^"([^"]+)","(\d+)"/);
      if (!m) continue;
      const name = m[1].toLowerCase();
      const pid = Number(m[2]);
      if (!map.has(name)) map.set(name, []);
      map.get(name).push(pid);
      pids.add(pid);
    }
  } catch (_) { /* tasklist unavailable — keep empty table */ }

  procCache = { at: now, map, pids };
  return procCache;
}

function pidAlive(pid) {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err && err.code === 'EPERM';
  }
}

function resolvePid(session, snap) {
  const table = snap || snapshot();
  if (session.pid && table.pids.has(session.pid)) return session.pid;
  for (const name of session.exeNames || []) {
    const pids = table.map.get(name);
    if (!pids || !pids.length) continue;
    const free = pids.find(pid => !sessions.some(other => other !== session && other.pid === pid));
    return free || pids[0];
  }
  return 0;
}

/* ------------------------------------------------------------------ */
/* stats                                                               */
/* ------------------------------------------------------------------ */

function addSeconds(game, seconds) {
  if (!game || !Number.isFinite(seconds) || seconds <= 0) return;
  const entry = stats.games[game] || (stats.games[game] = { auto: 0 });
  entry.auto = Math.round((entry.auto + seconds) * 10) / 10;
  statsDirty = true;
  scheduleSave();
}

function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    if (statsDirty) saveStats();
  }, 15000);
}

function saveStats() {
  statsDirty = false;
  writeJson(config.statsPath(), { app: 'GameLauncher', schema: 1, games: stats.games });
}

function getStats() {
  return { games: JSON.parse(JSON.stringify(stats.games)) };
}

function setStats(data) {
  const source = data && data.games && typeof data.games === 'object' ? data.games : {};
  const next = {};
  for (const [name, value] of Object.entries(source)) {
    const auto = Number(value && value.auto);
    if (!name || !Number.isFinite(auto) || auto <= 0) continue;
    next[name] = { auto: Math.round(auto * 10) / 10 };
  }
  stats = { games: next };
  saveStats();
  emit(true);
  return getStats();
}

function renameGame(from, to) {
  if (!from || !to || from === to) return;
  if (!stats.games[from]) return;
  stats.games[to] = stats.games[from];
  delete stats.games[from];
  saveStats();
}

function forgetGame(name) {
  if (!name || !stats.games[name]) return;
  delete stats.games[name];
  saveStats();
}

/* ------------------------------------------------------------------ */
/* sessions                                                            */
/* ------------------------------------------------------------------ */

function persist() {
  writeJson(config.sessionPath(), {
    app: 'GameLauncher',
    schema: 1,
    sessions: sessions.map(s => ({
      id: s.id,
      game: s.game,
      itemName: s.itemName,
      exeNames: s.exeNames,
      pid: s.pid,
      startedAt: s.startedAt
    }))
  });
}

function startSession(entry) {
  const exeNames = (entry.exeNames || [])
    .map(name => String(name || '').toLowerCase().trim())
    .filter(Boolean);

  const duplicate = sessions.find(s => s.alive && s.game === entry.game && s.itemName === entry.itemName);
  if (duplicate) return duplicate;

  const session = {
    id: uid(),
    game: entry.game,
    itemName: entry.itemName || '',
    exeNames,
    pid: entry.pid || null,
    startedAt: new Date().toISOString(),
    alive: !!entry.pid
  };
  sessions.push(session);
  if (!gameLast.has(session.game)) gameLast.set(session.game, Date.now());
  persist();
  emit();
  return session;
}

function runningState() {
  const now = Date.now();
  const alive = sessions.filter(s => s.alive);
  const gameStart = new Map();
  for (const s of alive) {
    const started = Date.parse(s.startedAt) || now;
    const prev = gameStart.get(s.game);
    if (prev == null || started < prev) gameStart.set(s.game, started);
  }
  return {
    sessions: alive.map(s => ({
      id: s.id,
      game: s.game,
      itemName: s.itemName,
      pid: s.pid,
      exe: (s.exeNames || [])[0] || '',
      startedAt: s.startedAt,
      seconds: Math.max(0, Math.round((now - (Date.parse(s.startedAt) || now)) / 1000))
    })),
    games: [...gameStart.entries()].map(([name, started]) => ({
      name,
      seconds: Math.max(0, Math.round((now - started) / 1000))
    }))
  };
}

function emit(force) {
  const payload = runningState();
  const key = JSON.stringify(payload.games.map(g => [g.name, Math.floor(g.seconds / 10)]))
    + '|' + payload.sessions.map(s => s.id).join(',');
  const changed = key !== lastStateKey;
  lastStateKey = key;
  // stay quiet while idle — no need to repaint the UI every tick
  if (!changed && !payload.sessions.length && !force) return payload;
  onUpdate(payload, changed);
  return payload;
}

function tick() {
  if (closing) return runningState();
  // nothing tracked → do not even spawn tasklist
  if (!sessions.length) {
    if (lastStateKey !== '') {
      lastStateKey = '';
      onUpdate(runningState(), true);
    }
    return runningState();
  }

  const snap = snapshot();
  const now = Date.now();
  const active = new Set();
  let changed = false;
  const before = sessions.length;

  for (const session of sessions) {
    const pid = resolvePid(session, snap);
    if (pid) {
      if (session.pid !== pid) { session.pid = pid; changed = true; }
      session.alive = true;
      active.add(session.game);
    } else {
      session.alive = false;
    }
  }

  sessions = sessions.filter(session => {
    if (session.alive) return true;
    const started = Date.parse(session.startedAt) || now;
    if (!session.pid && now - started < PENDING_TIMEOUT) return true;
    return false;
  });
  if (sessions.length !== before) changed = true;

  for (const game of active) {
    const last = gameLast.get(game);
    if (last) addSeconds(game, (now - last) / 1000);
    gameLast.set(game, now);
  }
  for (const game of [...gameLast.keys()]) {
    if (!active.has(game)) gameLast.delete(game);
  }

  if (changed) persist();
  return emit();
}

function listRunning() {
  tick();
  return runningState();
}

/* ------------------------------------------------------------------ */
/* closing                                                             */
/* ------------------------------------------------------------------ */

function killTarget(session, force) {
  const snap = snapshot(true);
  if (session.pid && snap.pids.has(session.pid)) {
    const args = ['/PID', String(session.pid)];
    if (force) args.push('/F', '/T');
    try {
      execFileSync('taskkill', args, { windowsHide: true, timeout: 7000 });
    } catch (_) { /* already gone or access denied */ }
    return;
  }
  for (const name of session.exeNames || []) {
    if (!snap.map.has(name)) continue;
    const args = ['/IM', name];
    if (force) args.push('/F', '/T');
    try {
      execFileSync('taskkill', args, { windowsHide: true, timeout: 7000 });
    } catch (_) { /* ignore */ }
  }
}

async function closeSessions(ids) {
  closing = true;
  try {
    tick();
  const alive = sessions.filter(s => s.alive);
  const targets = Array.isArray(ids) && ids.length
    ? alive.filter(s => ids.indexOf(s.id) >= 0)
    : alive;

  if (!targets.length) {
    return {
      ok: false,
      closed: 0,
      log: ['Нечего закрывать: лаунчер не видит программ, запущенных через него.']
    };
  }

  const log = [];
  for (const session of targets) killTarget(session, false);
  await sleep(2200);

  let closed = 0;
  for (const session of targets) {
    killTarget(session, true);
    await sleep(150);

    const snap = snapshot(true);
    const stillAlive = session.pid
      ? snap.pids.has(session.pid)
      : (session.exeNames || []).some(name => snap.map.has(name));

    let line;
    if (!stillAlive) {
      line = `[OK] ${session.itemName || session.game} — закрыто`;
      closed++;
    } else {
      line = `[ERR] ${session.itemName || session.game} — не отвечает на закрытие`;
    }
    log.push(line);
    config.appendLog(line);
  }

  const targetSet = new Set(targets);
  sessions = sessions.filter(s => !targetSet.has(s));
  for (const game of new Set(targets.map(s => s.game))) gameLast.delete(game);

  persist();
  saveStats();
  emit(true);

  return { ok: closed > 0, closed, log };
  } finally {
    closing = false;
  }
}

/* ------------------------------------------------------------------ */
/* lifecycle                                                           */
/* ------------------------------------------------------------------ */

function start() {
  const storedStats = readJson(config.statsPath(), { games: {} });
  stats = { games: storedStats && storedStats.games && typeof storedStats.games === 'object' ? storedStats.games : {} };

  const stored = readJson(config.sessionPath(), { sessions: [] });
  const now = Date.now();
  sessions = (Array.isArray(stored.sessions) ? stored.sessions : [])
    .filter(s => s && s.game && (now - (Date.parse(s.startedAt) || now)) < SESSION_MAX_AGE)
    .map(s => ({
      id: s.id || uid(),
      game: s.game,
      itemName: s.itemName || '',
      exeNames: Array.isArray(s.exeNames) ? s.exeNames : [],
      pid: s.pid || null,
      startedAt: s.startedAt || new Date().toISOString(),
      alive: false
    }));

  tick();
  timer = setInterval(tick, TICK_MS);
}

function stop() {
  if (timer) clearInterval(timer);
  timer = null;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  saveStats();
  persist();
}

function setUpdateHandler(handler) {
  onUpdate = typeof handler === 'function' ? handler : () => {};
}

module.exports = {
  start, stop, tick, setUpdateHandler,
  startSession, listRunning, runningState, closeSessions,
  getStats, setStats, renameGame, forgetGame, saveStats
};
