'use strict';

/* Launch profiles — named sets of items (e.g. «Турнир» = CS2 + Teams + Radmin)
   stored in profiles.json next to config.ini. Entries reference a game by name
   and an item by name, so they survive config.ini rewrites. */

const fs = require('fs');
const config = require('./config');

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function cleanEntry(entry) {
  if (!entry) return null;
  const game = String(entry.game || '').trim();
  const item = String(entry.item || '').trim();
  if (!game) return null;
  return { game, item };
}

function cleanList(raw) {
  const out = [];
  const seen = new Set();
  for (const entry of raw) {
    const clean = cleanEntry(entry);
    if (!clean) continue;
    const key = `${clean.game}\u0000${clean.item}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

function load() {
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(config.profilesPath(), 'utf8'));
  } catch (_) {
    return [];
  }
  const list = parsed && Array.isArray(parsed.profiles) ? parsed.profiles : [];
  return list
    .filter(p => p && typeof p.name === 'string' && p.name.trim())
    .map(p => ({
      id: String(p.id || uid()),
      name: p.name.trim(),
      entries: cleanList(Array.isArray(p.entries) ? p.entries : [])
    }));
}

function persist(list) {
  config.ensureDir();
  try {
    fs.writeFileSync(
      config.profilesPath(),
      JSON.stringify({ app: 'GameLauncher', schema: 1, profiles: list }, null, 2),
      'utf8'
    );
  } catch (_) { /* ignore */ }
}

function saveProfile(profile) {
  const data = profile || {};
  const name = String(data.name || '').trim();
  if (!name) return { ok: false, error: 'Название профиля не может быть пустым' };
  const entries = cleanList(Array.isArray(data.entries) ? data.entries : []);
  if (!entries.length) return { ok: false, error: 'В профиле нет ни одного пункта' };

  const list = load();
  const id = String(data.id || '');
  if (id) {
    const index = list.findIndex(p => p.id === id);
    if (index < 0) return { ok: false, error: 'Профиль не найден' };
    list[index] = { id, name, entries };
  } else {
    const fresh = uid();
    list.push({ id: fresh, name, entries });
    persist(list);
    return { ok: true, id: fresh, profiles: load() };
  }
  persist(list);
  return { ok: true, id, profiles: load() };
}

function deleteProfile(id) {
  const list = load();
  if (!list.some(p => p.id === id)) return { ok: false, error: 'Профиль не найден' };
  persist(list.filter(p => p.id !== id));
  return { ok: true, profiles: load() };
}

function setProfiles(raw) {
  const list = (Array.isArray(raw) ? raw : [])
    .filter(p => p && typeof p.name === 'string' && p.name.trim())
    .map(p => ({
      id: String(p.id || uid()),
      name: p.name.trim(),
      entries: cleanList(Array.isArray(p.entries) ? p.entries : [])
    }))
    .filter(p => p.entries.length > 0);
  persist(list);
  return load();
}

// Keep profiles pointing at a game after it is renamed in config.ini.
function renameGame(from, to) {
  if (!from || !to || from === to) return;
  const list = load();
  let touched = false;
  for (const profile of list) {
    for (const entry of profile.entries) {
      if (entry.game === from) { entry.game = to; touched = true; }
    }
  }
  if (touched) persist(list);
}

module.exports = { load, saveProfile, deleteProfile, setProfiles, renameGame };
