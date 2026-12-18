'use strict';

/* Game Launcher — renderer.
   UI strings go through t('русский текст') from i18n.js; Russian is the source
   language, EN / ZH live in the dictionary. */

const api = window.launcher;
const $ = id => document.getElementById(id);
const t = (key, vars) => window.I18N.t(key, vars);

const SIGIL_RE = /^[01]{49}$/;

/* argument presets — plain-language names, click toggles the whole set */
const PRESETS = [
  { label: 'БЕЗ ИНТРО', args: '-novid', tip: 'Source / Valve: пропустить вступительный ролик' },
  { label: 'ОКНО', args: '-windowed', tip: 'Запуск в окне вместо полного экрана' },
  { label: 'ПОЛНЫЙ ЭКРАН', args: '-fullscreen', tip: 'Принудительно полный экран' },
  { label: 'БЕЗ РАМОК', args: '-popupwindow', tip: 'Окно без рамки — удобно для второго монитора' },
  { label: 'DX11', args: '-dx11', tip: 'Запуск на DirectX 11' },
  { label: 'DX12', args: '-dx12', tip: 'Запуск на DirectX 12' },
  { label: '720P', args: '-w 1280 -h 720', tip: 'Оконный режим 1280×720' },
  { label: '1080P', args: '-w 1920 -h 1080', tip: 'Оконный режим 1920×1080' },
  { label: 'UNREAL', args: '-windowed -ResX=1920 -ResY=1080', tip: 'Unreal Engine: окно 1920×1080' },
  { label: 'UNITY', args: '-screen-fullscreen 0 -screen-width 1920 -screen-height 1080', tip: 'Unity: окно 1920×1080' },
  { label: 'ВЫСОКИЙ ПРИОРИТЕТ', args: '-high', tip: 'Просит у Windows повышенный приоритет процесса' }
];

const state = {
  games: [],
  stats: { games: {} },
  settings: {
    theme: 'dark', transitions: true, language: 'ru',
    scale: 100, tray: false, autostart: false, sort: 'order'
  },
  running: { sessions: [], games: [] },
  runningAt: Date.now(),
  profiles: [],
  current: '',
  selected: new Set(),
  view: 'library',
  busy: false,
  steam: [],
  editGame: '',
  editIndex: null,
  sigilBits: '',
  version: '3.4.0',
  project: {
    name: 'Game Launcher',
    author: 'Magifox163',
    github: 'https://github.com/chivos38/game-launcher',
    gitcode: 'https://gitcode.com/Chivos123/game-launcher',
    githubReleases: 'https://github.com/chivos38/game-launcher/releases/latest',
    gitcodeReleases: 'https://gitcode.com/Chivos123/game-launcher/releases'
  },
  update: { checking: false, result: null, dismissed: false },
  configPath: '',
  dataDir: '',
  query: '',
  filter: 'all',
  showHidden: false,
  profileDraft: null
};

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
}

function pad(n) {
  return String(n).padStart(2, '0');
}

function num(value) {
  const parsed = Number(String(value == null ? 0 : value).replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : 0;
}

function shortPath(target) {
  if (!target) return '—';
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(target)) return target;
  const parts = String(target).split(/[\\/]/);
  return parts[parts.length - 1] || target;
}

function itemKind(item) {
  if (/^steam:\/\//i.test(item.path)) return 'STEAM';
  if (/^https?:\/\//i.test(item.path)) return 'URL';
  return 'EXE';
}

function itemDetail(item) {
  const bits = [shortPath(item.path)];
  if (item.args) bits.push('ARGS');
  if (Number(item.delay) > 0) bits.push(t('+{n} С', { n: item.delay }));
  if (item.missing) bits.push(t('НЕТ ФАЙЛА'));
  return bits.join(' · ');
}

function currentGame() {
  return state.games.find(g => g.name === state.current) || { name: '', items: [], hours: 0, sigil: '', hidden: false };
}

function getGame(name) {
  return state.games.find(g => g.name === name) || null;
}

function chosenIndices() {
  return [...state.selected].filter(i => Number.isInteger(i)).sort((a, b) => a - b);
}

function ruPlural(n, one, few, many) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

function gamesWord(n) {
  const lang = window.I18N.lang();
  if (lang === 'ru') return ruPlural(n, 'игра', 'игры', 'игр');
  if (lang === 'zh') return '款游戏';
  return n === 1 ? 'game' : 'games';
}

function procWord(n) {
  const lang = window.I18N.lang();
  if (lang === 'ru') return ruPlural(n, 'ПРОЦЕСС', 'ПРОЦЕССА', 'ПРОЦЕССОВ');
  if (lang === 'zh') return '个进程';
  return n === 1 ? 'process' : 'processes';
}

function autoSeconds(name) {
  const entry = state.stats.games[name];
  return entry && Number.isFinite(entry.auto) ? entry.auto : 0;
}

function gameSeconds(game) {
  const manual = num(game.hours) * 3600;
  return manual + autoSeconds(game.name);
}

function fmtSpan(seconds) {
  const total = Math.max(0, Math.round(seconds || 0));
  const h = Math.floor(total / 3600);
  const m = Math.round((total % 3600) / 60);
  if (h > 0) return t('{h} Ч {m} М', { h, m: pad(m) });
  if (m > 0) return t('{m} М', { m });
  return t('{s} С', { s: total });
}

function fmtShort(seconds) {
  if (!seconds || seconds < 30) return '—';
  const h = Math.floor(seconds / 3600);
  if (h > 0) return t('{h}Ч', { h });
  return t('{m}М', { m: Math.max(1, Math.round(seconds / 60)) });
}

function fmtClock(seconds) {
  const total = Math.max(0, Math.round(seconds || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function toast(message, duration) {
  const el = $('toast');
  el.textContent = String(message).toUpperCase();
  el.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('show'), Math.max(1200, Number(duration) || 2600));
}

/* press-flash — only on rows/buttons */
function pulse(el) {
  if (!el) return;
  el.classList.add('pulse');
  setTimeout(() => el.classList.remove('pulse'), 70);
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/* graphite shutter between sections (no white takeover) */
let flashTimer = null;
function transition(swap) {
  if (!state.settings.transitions) { swap(); return; }
  const flash = $('flash');
  flash.classList.add('on');
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => {
    swap();
    requestAnimationFrame(() => requestAnimationFrame(() => flash.classList.remove('on')));
  }, 90);
}

/* ------------------------------------------------------------------ */
/* tooltip                                                             */
/* ------------------------------------------------------------------ */

let tipEl = null;

function showTip(target) {
  if (!tipEl) tipEl = $('tip');
  const text = target.dataset.tip;
  if (!text) return;
  tipEl.textContent = text;
  tipEl.classList.remove('hidden');

  const rect = target.getBoundingClientRect();
  const margin = 10;
  tipEl.style.left = '0px';
  tipEl.style.top = '0px';
  const width = tipEl.offsetWidth;
  const height = tipEl.offsetHeight;

  let left = rect.left;
  let top = rect.bottom + 8;
  if (left + width > window.innerWidth - margin) left = window.innerWidth - width - margin;
  if (top + height > window.innerHeight - margin) top = rect.top - height - 8;

  tipEl.style.left = `${Math.max(margin, left)}px`;
  tipEl.style.top = `${Math.max(margin, top)}px`;
}

function hideTip() {
  if (tipEl) tipEl.classList.add('hidden');
}

function bindTooltips() {
  document.addEventListener('mouseover', event => {
    const hint = event.target.closest('.hint');
    if (hint) showTip(hint);
    else if (tipEl) tipEl.classList.add('hidden');
  });
  document.addEventListener('mouseout', event => {
    if (event.target.closest('.hint')) hideTip();
  });
  document.addEventListener('focusin', event => {
    const hint = event.target.closest('.hint');
    if (hint) showTip(hint);
  });
  document.addEventListener('focusout', () => hideTip());
  window.addEventListener('scroll', hideTip, true);
}

/* ------------------------------------------------------------------ */
/* boot                                                                */
/* ------------------------------------------------------------------ */

async function boot() {
  const data = await api.initial();
  applyState(data);
  applySettings();
  bindEvents();
  bindTooltips();
  renderPresets();
  refreshAll();
  loadEditGame(state.games[0] ? state.games[0].name : '');
  ensureProfileDraft();
  bindWizardEvents();
  startClock();

  if (!state.settings.onboarded) openWizard();
  else if (!data.hasConfig || state.games.length === 0) await runSetup();
}

function applyState(data) {
  if (!data) return;
  if (Array.isArray(data.games)) state.games = data.games;
  if (data.stats) state.stats = data.stats;
  if (data.settings) state.settings = { ...state.settings, ...data.settings };
  if (data.running) {
    state.running = data.running;
    state.runningAt = Date.now();
  }
  if (Array.isArray(data.profiles)) state.profiles = data.profiles;
  if (data.version) state.version = data.version;
  if (data.project && typeof data.project === 'object') state.project = { ...state.project, ...data.project };
  if (data.configPath) state.configPath = data.configPath;
  if (data.dataDir) state.dataDir = data.dataDir;
}

function startClock() {
  const tick = () => {
    const now = new Date();
    $('tb-clock').textContent = `${pad(now.getHours())}:${pad(now.getMinutes())}`;

    const live = (state.running.games || [])[0];
    if (live) {
      const elapsed = live.seconds + (Date.now() - state.runningAt) / 1000;
      $('status-time').textContent = fmtClock(elapsed);
    }
  };
  tick();
  setInterval(tick, 1000);
  window.addEventListener('focus', tick);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
}

/* ------------------------------------------------------------------ */
/* views                                                               */
/* ------------------------------------------------------------------ */

function goView(view) {
  if (view === state.view) return;
  transition(() => {
    document.querySelectorAll('.view').forEach(v => {
      v.classList.toggle('is-active', v.dataset.view === view);
    });
    document.querySelectorAll('.nav-tab').forEach(tab => {
      tab.classList.toggle('is-active', tab.dataset.view === view);
    });
    state.view = view;
    if (view === 'manage') {
      refreshManageLists();
      if (!state.editGame) loadEditGame(state.current || (state.games[0] && state.games[0].name));
    }
    if (view === 'profiles') {
      ensureProfileDraft();
      renderProfiles();
    }
    if (view === 'journal') {
      const list = $('log-list');
      list.scrollTop = list.scrollHeight;
    }
    if (view === 'settings') renderDataBlock();
  });
}

function setPanel(panel) {
  document.querySelectorAll('.seg').forEach(seg => {
    seg.classList.toggle('is-active', seg.dataset.panel === panel);
  });
  document.querySelectorAll('.panel').forEach(p => {
    p.classList.toggle('is-active', p.id === panel);
  });
  if (panel === 'p-edit' && !state.editGame) loadEditGame(state.current);
}

/* ------------------------------------------------------------------ */
/* catalog: search, filters, sorting                                   */
/* ------------------------------------------------------------------ */

function isSteamGame(game) {
  return (game.items || []).some(item => /^steam:\/\//i.test(item.path || ''));
}

function visibleEntries() {
  const query = state.query.trim().toLowerCase();
  const filtered = [];
  state.games.forEach((game, index) => {
    if (game.hidden && !state.showHidden) return;
    if (state.filter === 'steam' && !isSteamGame(game)) return;
    if (state.filter === 'own' && isSteamGame(game)) return;
    if (query && !game.name.toLowerCase().includes(query)) return;
    filtered.push({ game, index });
  });

  const sort = state.settings.sort || 'order';
  if (sort === 'name') {
    filtered.sort((a, b) => a.game.name.localeCompare(b.game.name, undefined, { sensitivity: 'base' }));
  } else if (sort === 'time') {
    filtered.sort((a, b) => gameSeconds(b.game) - gameSeconds(a.game));
  } else if (sort === 'added') {
    filtered.sort((a, b) => (b.game.added || 0) - (a.game.added || 0));
  }
  return filtered;
}

function defaultSelection(game) {
  return new Set((game.items || []).map((it, i) => (it.isDefault ? i : null)).filter(i => i !== null));
}

/* ------------------------------------------------------------------ */
/* rendering                                                           */
/* ------------------------------------------------------------------ */

function refreshAll() {
  if (!state.games.length) {
    state.current = '';
    state.selected = new Set();
  } else {
    const visible = visibleEntries();
    if (!visible.some(entry => entry.game.name === state.current)) {
      const first = visible[0] && visible[0].game;
      if (first) {
        state.current = first.name;
        state.selected = defaultSelection(first);
      } else if (!getGame(state.current)) {
        const fallback = state.games[0];
        state.current = fallback.name;
        state.selected = defaultSelection(fallback);
      }
    }
  }

  renderCatalog();
  renderItems();
  updateStatus();
  refreshManageLists();
  renderDataBlock();
  renderUpdateUI();
  if (state.view === 'profiles' || state.profileDraft) renderProfiles();
}

function runningGameNames() {
  return new Set((state.running.games || []).map(g => g.name));
}

function renderCatalog() {
  const list = $('game-list');
  const total = state.games.length;
  const live = runningGameNames();
  const entries = visibleEntries();

  $('cat-total').textContent = entries.length === total ? pad(total) : `${pad(entries.length)}/${pad(total)}`;
  $('tb-games').textContent = pad(total);
  $('set-games').textContent = total;
  $('cat-search-clear').classList.toggle('hidden', !state.query);

  if (!total) {
    list.innerHTML = `<div class="pick-empty">${esc(t('Картотека пуста — добавьте игру.'))}</div>`;
    return;
  }
  if (!entries.length) {
    const allHidden = state.games.length > 0 && state.games.every(g => g.hidden) && !state.query.trim() && !state.showHidden && state.filter !== 'steam' && state.filter !== 'own';
    list.innerHTML = `<div class="pick-empty">${esc(t(allHidden ? 'Все игры скрыты. Включите фильтр «СКРЫТЫЕ», чтобы увидеть их.' : 'Ничего не найдено — измените запрос или фильтр.'))}</div>`;
    return;
  }

  list.innerHTML = entries.map(({ game: g, index: i }) => {
    const missing = g.items.filter(it => it.missing).length;
    const parts = [t('ПУНКТОВ {n}', { n: pad(g.items.length) })];
    if (missing) parts.push(t('НЕТ ФАЙЛОВ {n}', { n: missing }));
    if (g.hidden) parts.push(t('СКРЫТА'));
    return `
      <div class="game-row ${g.name === state.current ? 'is-active' : ''} ${live.has(g.name) ? 'is-live' : ''} ${g.hidden ? 'is-hidden' : ''}" data-game="${esc(g.name)}">
        <span class="game-idx mono">${live.has(g.name) ? '▶' : pad(i + 1)}</span>
        <span class="game-main">
          <span class="game-name">${esc(g.name)}</span>
          <span class="game-sub">${esc(parts.join(' · '))}</span>
        </span>
        <span class="game-meta mono">${fmtShort(gameSeconds(g))}</span>
      </div>`;
  }).join('');

  const active = list.querySelector('.game-row.is-active');
  if (active) active.scrollIntoView({ block: 'nearest' });
}

function hash(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1;
}

function generatePattern(name) {
  let h = hash(String(name || 'game launcher'));
  const bits = new Array(49).fill(0);
  for (let r = 0; r < 7; r++) {
    const half = [];
    for (let c = 0; c < 4; c++) {
      h ^= h << 13; h >>>= 0;
      h ^= h >>> 17;
      h ^= h << 5; h >>>= 0;
      half.push(h & 1);
    }
    const row = [half[0], half[1], half[2], half[3], half[2], half[1], half[0]];
    for (let c = 0; c < 7; c++) bits[r * 7 + c] = row[c];
  }
  bits[24] = 1;
  return bits;
}

function patternFor(name, sigil) {
  if (sigil && SIGIL_RE.test(sigil)) return sigil.split('').map(Number);
  return generatePattern(name);
}

function renderSigil(name, sigil) {
  const bits = patternFor(name, sigil);
  let html = '';
  for (let i = 0; i < 49; i++) {
    if (i === 24) html += '<i class="acc"></i>';
    else html += bits[i] ? '<i class="on"></i>' : '<i></i>';
  }
  $('hero-sigil').innerHTML = html;
}

function renderHero() {
  const game = currentGame();
  const index = state.games.findIndex(g => g.name === state.current);
  const items = game.items.length;
  const picked = chosenIndices().length;
  const ratio = items ? Math.round((picked / items) * 100) : 0;
  const live = runningGameNames().has(game.name);
  const missing = game.items.filter(it => it.missing).length;

  $('hero-idx').textContent = state.games.length
    ? `${pad(index + 1)}/${pad(state.games.length)}`
    : '00/00';
  $('hero-title').textContent = game.name || t('НЕТ ИГРЫ');
  $('hero-items').textContent = items;
  $('hero-active').textContent = picked;
  $('hero-hours').textContent = fmtSpan(gameSeconds(game));
  $('hero-running').classList.toggle('hidden', !live);
  $('hero-hidden').classList.toggle('hidden', !game.hidden);
  const hideBtn = $('btn-hide-current');
  if (hideBtn) {
    hideBtn.classList.toggle('hidden', !game.name);
    hideBtn.textContent = game.hidden ? t('ПОКАЗАТЬ') : t('СКРЫТЬ');
    hideBtn.title = game.hidden ? t('Вернуть игру в картотеку') : t('Скрыть игру из картотеки');
  }
  $('hero-meter').style.width = `${ratio}%`;
  $('play-foot').textContent = `${picked} / ${items}`;

  const notes = [];
  notes.push(items ? t('Готово к запуску: {picked} из {items}', { picked, items }) : t('В этой игре нет пунктов запуска'));
  if (missing) notes.push(t('не найдено путей: {n}', { n: missing }));
  if (live) notes.push(t('запущена сейчас'));
  if (game.hidden) notes.push(t('скрыта из картотеки'));
  $('hero-note').textContent = notes.join(' · ');

  renderSigil(game.name, game.sigil);
}

function renderItems() {
  const game = currentGame();
  const list = $('item-list');

  if (!game.items.length) {
    list.innerHTML = `<div class="pick-empty">${esc(t('Пунктов нет. Добавьте их в разделе УПРАВЛЕНИЕ.'))}</div>`;
    return;
  }

  const hintTitle = t('CTRL+КЛИК — ЗАПУСТИТЬ ТОЛЬКО ЭТОТ ПУНКТ');
  list.innerHTML = game.items.map((item, i) => {
    const on = state.selected.has(i);
    const tagClass = item.missing ? 'item-tag item-tag--warn' : 'item-tag';
    return `
      <div class="item-row ${on ? 'is-on' : ''}" data-index="${i}" title="${esc(hintTitle)}">
        <span class="item-box mono">${on ? '&#10003;' : ''}</span>
        <span class="item-main">
          <span class="item-name">${esc(item.name)}</span>
          <span class="item-path mono">${esc(itemDetail(item))}</span>
        </span>
        <span class="${tagClass}">${item.missing ? esc(t('НЕТ ФАЙЛА')) : itemKind(item)}</span>
      </div>`;
  }).join('');
}

function renderTelemetry() {
  const totalItems = state.games.reduce((n, g) => n + g.items.length, 0);
  const totalSeconds = state.games.reduce((n, g) => n + gameSeconds(g), 0);

  $('tel-games').textContent = state.games.length;
  $('tel-items').textContent = totalItems;
  $('tel-hours').textContent = fmtSpan(totalSeconds);
  $('tel-theme').textContent = state.settings.theme.toUpperCase();
  $('tel-version').textContent = state.version;
  $('tel-config').textContent = state.configPath || '—';
  $('set-path').textContent = state.configPath || '—';
  $('set-version').textContent = state.version;
  $('set-games').textContent = state.games.length;
  $('set-items').textContent = totalItems;
  $('version').textContent = `v${state.version}`;
}

function updateStatus() {
  const game = currentGame();
  const picked = chosenIndices().length;
  const totalItems = state.games.reduce((n, g) => n + g.items.length, 0);
  const running = state.running.games || [];
  const live = running[0];

  $('status-mid').textContent = game.items.length
    ? t('ВЫБРАНО {picked} ИЗ {total} · ПУНКТОВ ВСЕГО {items} · {games} {word}', {
      picked, total: game.items.length, items: totalItems,
      games: state.games.length, word: gamesWord(state.games.length).toUpperCase()
    })
    : t('КАРТОТЕКА: {games} {word} · ПУНКТОВ {items}', {
      games: state.games.length, word: gamesWord(state.games.length).toUpperCase(), items: totalItems
    });

  const button = $('bb-running');
  if (live) {
    button.classList.add('is-live');
    $('status-dot').className = 'dot';
    $('status-text').textContent = t('ЗАПУЩЕНО: {name}', { name: String(live.name).toUpperCase() });
    const elapsed = live.seconds + (Date.now() - state.runningAt) / 1000;
    $('status-time').textContent = fmtClock(elapsed);
  } else {
    button.classList.remove('is-live');
    $('status-dot').className = 'dot is-off';
    $('status-text').textContent = state.busy ? t('ЗАПУСК…') : t('НЕ ЗАПУЩЕНО');
    $('status-time').textContent = '';
  }

  const dot = $('status-dot');
  if (state.busy) dot.className = 'dot is-busy';

  renderHero();
  renderTelemetry();
  renderCatalogCounts();
}

function renderCatalogCounts() {
  const total = state.games.length;
  const visible = visibleEntries().length;
  $('cat-total').textContent = visible === total ? pad(total) : `${pad(visible)}/${pad(total)}`;
  $('tb-games').textContent = pad(total);
}

function selectGame(name) {
  const game = getGame(name);
  if (!game) return;
  state.current = name;
  state.selected = defaultSelection(game);
  refreshAll();
}

/* ------------------------------------------------------------------ */
/* log                                                                 */
/* ------------------------------------------------------------------ */

function pushLog(line, kind) {
  const list = $('log-list');
  const raw = String(line);
  const cls = kind
    || (/^\[ERR\]/.test(raw) ? 'err' : /^\[OK\]/.test(raw) ? 'ok' : /^(===|---)/.test(raw) ? 'head' : '');
  const isError = cls === 'err';
  const shown = window.I18N.localizeLog(raw);

  const row = document.createElement('div');
  row.className = `log-line ${cls}${isError ? 'has-copy' : ''}`;
  row.dataset.raw = raw;
  row.dataset.text = shown;

  const time = document.createElement('span');
  time.className = 'log-time';
  time.textContent = new Date().toLocaleTimeString('ru-RU', { hour12: false });

  const body = document.createElement('span');
  body.className = 'log-text';
  body.textContent = shown;

  row.append(time, body);

  if (isError) {
    const copy = document.createElement('button');
    copy.className = 'log-copy';
    copy.type = 'button';
    copy.title = t('Копировать ошибку');
    copy.addEventListener('click', event => {
      event.stopPropagation();
      copyLogRow(row, copy);
    });
    body.appendChild(copy);
  }

  list.appendChild(row);
  list.scrollTop = list.scrollHeight;

  $('log-count').textContent = list.children.length;
  $('log-errors').textContent = list.querySelectorAll('.err').length;
  $('log-empty').classList.add('hidden');
}

function relocalizeLog() {
  $('log-list').querySelectorAll('.log-line').forEach(row => {
    const shown = window.I18N.localizeLog(row.dataset.raw || row.dataset.text || '');
    row.dataset.text = shown;
    const body = row.querySelector('.log-text');
    if (body && body.firstChild) body.firstChild.nodeValue = shown;
    const copy = row.querySelector('.log-copy');
    if (copy) copy.title = t('Копировать ошибку');
  });
}

function copyLogRow(row, button) {
  const text = `${row.querySelector('.log-time').textContent}  ${row.dataset.text || ''}`;
  api.copyText(text).then(() => {
    if (button) {
      button.classList.add('done');
      setTimeout(() => button.classList.remove('done'), 700);
    }
    toast(t('Ошибка скопирована'));
  });
}

function clearLog() {
  $('log-list').innerHTML = '';
  $('log-count').textContent = '0';
  $('log-errors').textContent = '0';
  $('log-empty').classList.remove('hidden');
}

/* ------------------------------------------------------------------ */
/* launch                                                              */
/* ------------------------------------------------------------------ */

async function launchIndices(indices, header) {
  if (state.busy) return;
  if (!indices.length) {
    toast(t('Отметьте хотя бы один пункт'));
    return;
  }

  state.busy = true;
  const button = $('btn-launch');
  button.disabled = true;
  $('play-foot').textContent = t('ЗАПУСК…');
  updateStatus();

  pushLog(header || t('=== {game} — старт ===', { game: state.current }), 'head');

  try {
    const result = await api.launch(state.current, indices);
    if (result.running) {
      state.running = result.running;
      state.runningAt = Date.now();
    }
    toast(result.ok ? t('Запущено пунктов: {n}', { n: result.launched }) : t('Ничего не запущено'));
  } catch (err) {
    pushLog(`[ERR] ${err.message}`, 'err');
    toast(t('Ошибка запуска'));
  } finally {
    state.busy = false;
    button.disabled = false;
    updateStatus();
    renderCatalog();
  }
}

function launch() {
  launchIndices(chosenIndices());
}

async function stopAll() {
  let list;
  try {
    list = await api.listRunning();
  } catch (err) {
    pushLog(`[ERR] ${err.message}`, 'err');
    toast(t('Не удалось получить список процессов'));
    return;
  }

  state.running = list;
  state.runningAt = Date.now();
  updateStatus();

  if (!list.sessions.length) {
    pushLog('Нечего закрывать: лаунчер не видит программ, запущенных через него.', 'err');
    toast(t('Нечего закрывать'));
    return;
  }
  openRunningScreen(list.sessions);
}

/* ------------------------------------------------------------------ */
/* running processes screen                                            */
/* ------------------------------------------------------------------ */

function openRunningScreen(sessions) {
  $('run-sub').textContent = t(
    'ЛАУНЧЕР ЗАПУСКАЛ {n} {word} — СНИМИТЕ ОТМЕТКУ, ЧТОБЫ ОСТАВИТЬ ЕГО ОТКРЫТЫМ',
    { n: sessions.length, word: procWord(sessions.length) }
  );

  $('run-list').innerHTML = sessions.map(session => `
    <label class="run-row">
      <input type="checkbox" value="${esc(session.id)}" checked>
      <span class="run-main">
        <span class="run-name">${esc(session.itemName || session.game)}</span>
        <span class="run-game">${esc(session.game)}${session.exe ? ' · ' + esc(session.exe) : ''}</span>
      </span>
      <span class="run-meta">${session.pid ? 'PID ' + session.pid : t('БЕЗ PID')}</span>
      <span class="run-meta">${fmtClock(session.seconds)}</span>
    </label>`).join('');

  $('running-screen').classList.remove('hidden');
}

async function closeSelected() {
  const ids = [...$('run-list').querySelectorAll('input:checked')].map(input => input.value);
  if (!ids.length) {
    toast(t('Ничего не отмечено'));
    return;
  }

  $('run-go').disabled = true;
  pushLog('=== закрытие запущенных программ ===', 'head');

  try {
    const result = await api.closeLaunched(ids);
    result.log.forEach(line => pushLog(line));
    toast(result.closed ? t('Закрыто: {n}', { n: result.closed }) : t('Закрытие завершено'));
  } catch (err) {
    pushLog(`[ERR] ${err.message}`, 'err');
  } finally {
    $('run-go').disabled = false;
    $('running-screen').classList.add('hidden');
    try {
      state.running = await api.listRunning();
      state.runningAt = Date.now();
    } catch (_) { /* keep previous state */ }
    renderCatalog();
    updateStatus();
  }
}

/* ------------------------------------------------------------------ */
/* confirm — full screen takeover                                      */
/* ------------------------------------------------------------------ */

let confirmResolve = null;

function confirmAction(title, message) {
  $('confirm-title').textContent = title;
  $('confirm-msg').textContent = message;
  $('confirm-screen').classList.remove('hidden');
  return new Promise(resolve => { confirmResolve = resolve; });
}

function settleConfirm(value) {
  $('confirm-screen').classList.add('hidden');
  const resolve = confirmResolve;
  confirmResolve = null;
  if (resolve) resolve(value);
}

/* ------------------------------------------------------------------ */
/* management                                                          */
/* ------------------------------------------------------------------ */

function fillSelect(select, value) {
  const wanted = value || select.value;
  select.innerHTML = state.games
    .map(g => `<option value="${esc(g.name)}">${esc(g.name)}</option>`)
    .join('');
  if (wanted && state.games.some(g => g.name === wanted)) select.value = wanted;
}

function refreshManageLists() {
  fillSelect($('prog-game'));
  if (state.games.length && !$('prog-game').value) $('prog-game').value = state.games[0].name;
  updateNewPreview();
  updateItemPreview();
  if (state.editGame) renderEditItems();
}

function kindOf(path) {
  if (/^steam:\/\//i.test(path)) return 'STEAM';
  if (/^https?:\/\//i.test(path)) return 'URL';
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(path)) return 'PROTO';
  return 'EXE';
}

function updateNewPreview() {
  const name = $('new-game').value.trim();
  const item = $('new-item').value.trim();
  const path = $('new-path').value.trim();
  const args = $('new-args').value.trim();

  $('pv-name').textContent = name ? name.toUpperCase() : t('НАЗВАНИЕ ИГРЫ');
  $('pv-item').textContent = item || name || t('ПУНКТ —');
  $('pv-args').textContent = args || '—';
  $('pv-path').textContent = path || t('ПУТЬ НЕ УКАЗАН');
  $('pv-kind').textContent = kindOf(path);
}

function updateItemPreview() {
  const game = $('prog-game').value || '—';
  const name = $('prog-name').value.trim();
  const path = $('prog-path').value.trim();
  const delay = Number($('prog-delay').value) || 0;

  $('qv-name').textContent = name ? name.toUpperCase() : t('НАЗВАНИЕ ПУНКТА');
  $('qv-game').textContent = game;
  $('qv-delay').textContent = t('{s} С', { s: delay });
  $('qv-path').textContent = path || t('ПУТЬ НЕ УКАЗАН');
  $('qv-kind').textContent = kindOf(path);

  renderChain();
}

function renderChain() {
  const flow = $('chain-flow');
  if (!flow) return;

  const gameName = $('prog-game').value;
  const game = getGame(gameName) || { items: [] };
  const name = ($('prog-name').value.trim() || t('НОВЫЙ ПУНКТ')).toUpperCase();

  const nodes = game.items.map((item, i) => `
    <div class="chain-node" draggable="true" data-chain-index="${i}" title="${esc(t('Перетащите, чтобы изменить порядок'))}">
      <span class="mono">${pad(i + 1)}</span>
      <b>${esc(item.name)}</b>
      <i>${Number(item.delay) > 0 ? esc(t('+{n} С', { n: item.delay })) : esc(t('СРАЗУ'))}</i>
    </div>`);

  nodes.push(`
    <div class="chain-node is-new">
      <span class="mono">${pad(game.items.length + 1)}</span>
      <b>${esc(name)}</b>
      <i>${esc(t('НОВЫЙ ПУНКТ'))}</i>
    </div>`);

  flow.innerHTML = nodes.join('<span class="chain-arrow mono">&rarr;</span>');
}

/* ---- chain drag & drop ---- */

let chainDrag = null;

function clearChainDrag() {
  chainDrag = null;
  const flow = $('chain-flow');
  if (!flow) return;
  flow.classList.remove('is-drag');
  flow.querySelectorAll('.chain-node').forEach(node => {
    node.classList.remove('is-dragging', 'drop-before', 'drop-after');
  });
}

async function commitChainMove(from, to) {
  const gameName = $('prog-game').value;
  const result = await api.moveItem(gameName, from, to);
  if (!result || !result.ok) {
    toast(result && result.error ? t(result.error, result.errorVars) : t('Ошибка'));
    return;
  }
  if (result.games) state.games = result.games;
  refreshManageLists();
  renderChain();
  updateItemPreview();
  toast(t('Порядок запуска изменён'));
}

function bindChainDrag() {
  const flow = $('chain-flow');

  flow.addEventListener('dragstart', event => {
    const node = event.target.closest('.chain-node[draggable="true"]');
    if (!node) return;
    chainDrag = { from: Number(node.dataset.chainIndex), over: -1, after: false };
    node.classList.add('is-dragging');
    flow.classList.add('is-drag');
    event.dataTransfer.effectAllowed = 'move';
    try { event.dataTransfer.setData('text/plain', node.dataset.chainIndex); } catch (_) { /* ignore */ }
  });

  flow.addEventListener('dragover', event => {
    if (!chainDrag) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    const nodes = [...flow.querySelectorAll('.chain-node[draggable="true"]')];
    let target = -1;
    let after = false;
    for (const node of nodes) {
      const rect = node.getBoundingClientRect();
      if (event.clientX >= rect.left && event.clientX <= rect.right) {
        target = Number(node.dataset.chainIndex);
        after = event.clientX > rect.left + rect.width / 2;
        break;
      }
    }
    if (target < 0 && nodes.length) {
      const first = nodes[0].getBoundingClientRect();
      const last = nodes[nodes.length - 1].getBoundingClientRect();
      if (event.clientX < first.left) { target = Number(nodes[0].dataset.chainIndex); after = false; }
      else if (event.clientX > last.right) { target = Number(nodes[nodes.length - 1].dataset.chainIndex); after = true; }
    }
    chainDrag.over = target;
    chainDrag.after = after;
    nodes.forEach(node => {
      node.classList.remove('drop-before', 'drop-after');
      if (Number(node.dataset.chainIndex) !== target) return;
      node.classList.add(after ? 'drop-after' : 'drop-before');
    });
  });

  flow.addEventListener('drop', async event => {
    if (!chainDrag) return;
    event.preventDefault();
    const { from, over, after } = chainDrag;
    clearChainDrag();
    if (over < 0 || over === from) return;

    const game = getGame($('prog-game').value);
    const length = game ? game.items.length : 0;
    let to = over + (after ? 1 : 0);
    if (from < to) to -= 1;
    to = Math.max(0, Math.min(length - 1, to));
    if (to === from) return;
    await commitChainMove(from, to);
  });

  flow.addEventListener('dragend', clearChainDrag);
}

async function refreshAfterEdit(result, message) {
  if (!result || !result.ok) {
    toast(result && result.error ? t(result.error, result.errorVars) : t('Ошибка'));
    return false;
  }
  if (result.games) state.games = result.games;
  if (result.stats) state.stats = result.stats;
  refreshAll();
  if (state.editGame) loadEditGame(state.editGame);
  toast(message || t('Готово'));
  return true;
}

/* ------------------------------------------------------------------ */
/* edit panel                                                          */
/* ------------------------------------------------------------------ */

function editSigilFor(game) {
  if (game.sigil && SIGIL_RE.test(game.sigil)) return game.sigil;
  return generatePattern(game.name).join('');
}

function loadEditGame(name) {
  const game = getGame(name) || state.games[0] || null;
  state.editIndex = null;
  $('edit-item-form').classList.add('hidden');

  if (!game) {
    state.editGame = '';
    $('edit-name').value = '';
    $('edit-hours').value = 0;
    $('edit-hidden').checked = false;
    $('edit-code').textContent = '—';
    $('edit-sigil').innerHTML = '';
    $('edit-items').innerHTML = `<div class="edit-items-empty">${esc(t('Сначала добавьте игру.'))}</div>`;
    $('edit-items-count').textContent = '00';
    $('edit-auto').textContent = '—';
    $('edit-total').textContent = '—';
    return;
  }

  state.editGame = game.name;
  state.sigilBits = editSigilFor(game);

  fillSelect($('edit-game'), game.name);
  $('edit-name').value = game.name;
  $('edit-hours').value = game.hours || 0;
  $('edit-hidden').checked = !!game.hidden;
  $('edit-code').textContent = `#${pad(state.games.indexOf(game) + 1)}`;

  renderSigilEditor();
  renderEditItems();
  renderEditStats();
}

function renderEditStats() {
  const game = getGame(state.editGame);
  if (!game) return;
  const manualHours = num($('edit-hours').value);
  const auto = autoSeconds(game.name);
  $('edit-auto').textContent = fmtSpan(auto);
  $('edit-total').textContent = fmtSpan(auto + manualHours * 3600);
}

function renderSigilEditor() {
  const wrap = $('edit-sigil');
  const bits = state.sigilBits || new Array(49).fill('0').join('');
  let html = '';
  for (let i = 0; i < 49; i++) {
    if (i === 24) html += `<button type="button" class="acc" data-cell="24" title="${esc(t('Центр всегда акцентный'))}"></button>`;
    else html += `<button type="button" class="${bits[i] === '1' ? 'on' : ''}" data-cell="${i}"></button>`;
  }
  wrap.innerHTML = html;
}

function setSigilBit(index) {
  if (index === 24) return;
  const bits = state.sigilBits.split('');
  bits[index] = bits[index] === '1' ? '0' : '1';
  state.sigilBits = bits.join('');
  const cell = $('edit-sigil').querySelector(`[data-cell="${index}"]`);
  if (cell) cell.classList.toggle('on', bits[index] === '1');
}

function sigilInvert() {
  state.sigilBits = state.sigilBits.split('')
    .map((bit, i) => (i === 24 ? '1' : bit === '1' ? '0' : '1'))
    .join('');
  renderSigilEditor();
}

function sigilMirror() {
  const bits = state.sigilBits.split('');
  for (let r = 0; r < 7; r++) {
    for (let c = 0; c < 4; c++) bits[r * 7 + (6 - c)] = bits[r * 7 + c];
  }
  state.sigilBits = bits.join('');
  renderSigilEditor();
}

function sigilReset() {
  const name = $('edit-name').value.trim() || state.editGame;
  state.sigilBits = generatePattern(name).join('');
  renderSigilEditor();
}

function renderEditItems() {
  const game = getGame(state.editGame);
  const list = $('edit-items');
  if (!game) return;

  $('edit-items-count').textContent = pad(game.items.length);

  if (!game.items.length) {
    list.innerHTML = `<div class="edit-items-empty">${esc(t('Пунктов нет — добавьте новый.'))}</div>`;
    return;
  }

  list.innerHTML = game.items.map((item, i) => `
    <div class="edit-item-row ${state.editIndex === i ? 'is-open' : ''}" data-index="${i}">
      <span class="edit-item-idx mono">${pad(i + 1)}</span>
      <span class="edit-item-main">
        <span class="edit-item-name">${esc(item.name)}${item.missing ? ' · ' + esc(t('НЕТ ФАЙЛА')) : ''}</span>
        <span class="edit-item-path">${esc(item.path)}${item.args ? ' · ' + esc(item.args) : ''}${item.delay ? ' · ' + esc(t('+{n} С', { n: item.delay })) : ''}</span>
      </span>
      <span class="edit-item-btns">
        <button class="mini" data-act="edit" type="button">${esc(t('ИЗМЕНИТЬ'))}</button>
        <button class="mini mini--danger" data-act="delete" type="button">${esc(t('УДАЛИТЬ'))}</button>
      </span>
    </div>`).join('');
}

function openItemForm(index) {
  const game = getGame(state.editGame);
  if (!game) return;

  const form = $('edit-item-form');
  const item = index === -1 ? null : game.items[index];

  state.editIndex = index;
  form.classList.remove('hidden');

  $('edit-item-caption').textContent = item ? `#${pad(index + 1)} · ${item.name}` : t('НОВЫЙ ПУНКТ');
  $('edit-item-name').value = item ? item.name : '';
  $('edit-item-path').value = item ? item.path : '';
  $('edit-item-args').value = item ? item.args : '';
  $('edit-item-delay').value = item ? item.delay : 0;
  $('edit-item-default').checked = item ? !!item.isDefault : true;

  syncPresetState('edit-item-args');
  renderEditItems();
  form.scrollIntoView({ block: 'nearest' });
}

function closeItemForm() {
  state.editIndex = null;
  $('edit-item-form').classList.add('hidden');
  renderEditItems();
}

async function saveItemForm() {
  const game = getGame(state.editGame);
  if (!game) return;

  const name = $('edit-item-name').value.trim();
  const path = $('edit-item-path').value.trim();
  if (!name || !path) { toast(t('Нужны название и путь')); return; }

  const data = {
    name,
    path,
    args: $('edit-item-args').value.trim(),
    delay: Number($('edit-item-delay').value) || 0,
    isDefault: $('edit-item-default').checked
  };

  const result = state.editIndex === -1
    ? await api.addItem({ game: game.name, ...data })
    : await api.updateItem(game.name, state.editIndex, data);

  if (!result || !result.ok) {
    toast(result && result.error ? t(result.error, result.errorVars) : t('Ошибка'));
    return;
  }

  state.games = result.games || state.games;
  const wasNew = state.editIndex === -1;
  state.editIndex = null;
  $('edit-item-form').classList.add('hidden');
  refreshAll();
  loadEditGame(game.name);
  toast(wasNew ? t('Пункт добавлен') : t('Пункт сохранён'));
}

async function deleteEditItem(index) {
  const game = getGame(state.editGame);
  if (!game) return;
  const item = game.items[index];
  if (!item) return;

  const ok = await confirmAction(
    t('УДАЛИТЬ ПУНКТ?'),
    t('«{item}» исчезнет из списка запуска игры «{game}».\nФайлы на диске не затрагиваются.', { item: item.name, game: game.name })
  );
  if (!ok) return;

  const result = await api.deleteItem(game.name, index);
  if (!result || !result.ok) { toast(result && result.error ? t(result.error, result.errorVars) : t('Ошибка')); return; }
  state.games = result.games || state.games;
  refreshAll();
  loadEditGame(game.name);
  toast(t('Пункт удалён'));
}

async function saveGameCard() {
  const game = getGame(state.editGame);
  if (!game) return;

  const name = $('edit-name').value.trim();
  if (!name) { toast(t('Название не может быть пустым')); return; }

  const hours = num($('edit-hours').value);
  const auto = generatePattern(name).join('');
  const sigil = state.sigilBits === auto ? '' : state.sigilBits;
  const hidden = $('edit-hidden').checked;

  const result = await api.updateGame(game.name, { name, hours, sigil, hidden });
  if (!result || !result.ok) {
    toast(result && result.error ? t(result.error, result.errorVars) : t('Ошибка'));
    return;
  }

  state.games = result.games || state.games;
  if (result.stats) state.stats = result.stats;

  const renamed = result.renamed;
  if (renamed) {
    if (state.current === renamed.from) state.current = renamed.to;
    state.editGame = renamed.to;
  }

  refreshAll();
  loadEditGame(state.editGame);
  toast(renamed ? t('Переименовано в «{name}»', { name: renamed.to }) : t('Игра сохранена'));
}

async function deleteGameCard() {
  const game = getGame(state.editGame);
  if (!game) return;

  const ok = await confirmAction(
    t('УДАЛИТЬ ИГРУ?'),
    t('«{game}» и её пункты ({n}) исчезнут из лаунчера.\nФайлы самой игры не затрагиваются. Часы лаунчера по этой игре тоже удалятся.', {
      game: game.name,
      n: game.items.length
    })
  );
  if (!ok) return;

  const result = await api.deleteGame(game.name);
  if (!result || !result.ok) { toast(result && result.error ? t(result.error, result.errorVars) : t('Ошибка')); return; }

  state.games = result.games || state.games;
  if (result.stats) state.stats = result.stats;
  if (state.current === game.name) state.current = '';
  state.editGame = '';
  refreshAll();
  loadEditGame(state.games[0] ? state.games[0].name : '');
  toast(t('Игра «{name}» удалена', { name: game.name }));
}

async function toggleHiddenCurrent() {
  const game = currentGame();
  if (!game.name) return;
  const wasHidden = !!game.hidden;
  const result = await api.updateGame(game.name, { hidden: !wasHidden });
  if (!result || !result.ok) {
    toast(result && result.error ? t(result.error, result.errorVars) : t('Ошибка'));
    return;
  }
  state.games = result.games || state.games;
  if (result.stats) state.stats = result.stats;

  if (!wasHidden && !state.showHidden) {
    const next = visibleEntries().find(entry => entry.game.name !== game.name);
    if (next) {
      state.current = next.game.name;
      state.selected = defaultSelection(next.game);
    }
  }
  refreshAll();
  if (state.editGame === game.name) loadEditGame(game.name);
  toast(!wasHidden
    ? t('Игра скрыта — включите фильтр «СКРЫТЫЕ», чтобы увидеть её')
    : t('Игра снова в картотеке'));
}

/* ------------------------------------------------------------------ */
/* profiles                                                            */
/* ------------------------------------------------------------------ */

function newProfileDraft() {
  state.profileDraft = { id: '', name: '', entries: [] };
  renderProfiles();
}

function ensureProfileDraft() {
  if (state.profileDraft) return;
  if (state.profiles.length) loadProfile(state.profiles[0].id);
  else newProfileDraft();
}

function loadProfile(id) {
  const profile = state.profiles.find(p => p.id === id);
  if (!profile) { newProfileDraft(); return; }
  state.profileDraft = {
    id: profile.id,
    name: profile.name,
    entries: profile.entries.map(entry => ({ game: entry.game, item: entry.item }))
  };
  renderProfiles();
}

function renderProfiles() {
  renderProfileList();
  renderProfileEditor();
}

function renderProfileList() {
  const list = $('profile-list');
  if (!list) return;
  const draft = state.profileDraft || { id: '' };
  $('prof-count').textContent = pad(state.profiles.length);

  if (!state.profiles.length) {
    list.innerHTML = `<div class="pick-empty">${esc(t('Профилей пока нет. Создайте первый — например, «Турнир».'))}</div>`;
    return;
  }

  list.innerHTML = state.profiles.map((profile, i) => {
    const chain = profile.entries.map(entry => entry.item || entry.game).join(' → ');
    return `
      <div class="prof-row ${profile.id === draft.id ? 'is-active' : ''}" data-profile="${esc(profile.id)}">
        <span class="prof-idx mono">${pad(i + 1)}</span>
        <span class="prof-main">
          <span class="prof-name">${esc(profile.name)}</span>
          <span class="prof-sub">${esc(t('ПУНКТОВ {n}', { n: pad(profile.entries.length) }))} · ${esc(chain)}</span>
        </span>
        <button class="prof-go" type="button" data-act="launch" title="${esc(t('Запустить профиль'))}">▶</button>
      </div>`;
  }).join('');
}

function profileEntryKey(entry) {
  return `${entry.game}\u0000${entry.item}`;
}

function profileItem(entry) {
  const game = getGame(entry.game);
  if (!game) return null;
  return game.items.find(item => item.name === entry.item) || null;
}

function renderProfileEditor() {
  const draft = state.profileDraft;
  if (!draft) return;

  $('prof-name').value = draft.name || '';
  const index = draft.id ? state.profiles.findIndex(p => p.id === draft.id) : -1;
  $('prof-code').textContent = index >= 0 ? `#${pad(index + 1)}` : t('НОВЫЙ');

  let totalDelay = 0;
  draft.entries.forEach((entry, i) => {
    if (i === 0) return;
    const item = profileItem(entry);
    if (item) totalDelay += Number(item.delay) || 0;
  });

  $('prof-total').textContent = draft.entries.length;
  $('prof-delay').textContent = t('{s} С', { s: totalDelay });
  $('prof-delete').disabled = !draft.id;
  $('prof-launch').disabled = !draft.id || !draft.entries.length;
  $('prof-save').textContent = draft.id ? t('СОХРАНИТЬ') : t('СОЗДАТЬ ПРОФИЛЬ');

  renderProfileAvail();
  renderProfileOrder();
}

function renderProfileAvail() {
  const box = $('prof-avail');
  const draft = state.profileDraft;
  if (!box || !draft) return;

  const inDraft = new Set(draft.entries.map(profileEntryKey));
  let count = 0;
  let html = '';

  for (const game of state.games) {
    if (!game.items.length) continue;
    html += `<div class="avail-game">${esc(game.name)}</div>`;
    game.items.forEach(item => {
      count++;
      const on = inDraft.has(`${game.name}\u0000${item.name}`);
      html += `
        <div class="avail-item ${on ? 'is-in' : ''}" data-game="${esc(game.name)}" data-item="${esc(item.name)}">
          <span class="avail-box">${on ? '&#10003;' : ''}</span>
          <span class="avail-name">${esc(item.name)}</span>
        </div>`;
    });
  }

  $('prof-avail-count').textContent = pad(count);
  box.innerHTML = html || `<div class="avail-empty">${esc(t('В картотеке нет пунктов — добавьте их в разделе УПРАВЛЕНИЕ.'))}</div>`;
}

function renderProfileOrder() {
  const box = $('prof-order');
  const draft = state.profileDraft;
  if (!box || !draft) return;

  $('prof-order-count').textContent = pad(draft.entries.length);

  if (!draft.entries.length) {
    box.innerHTML = `<div class="prof-empty">${esc(t('Кликните пункты слева — они встанут в порядок запуска.'))}</div>`;
    return;
  }

  box.innerHTML = draft.entries.map((entry, i) => `
    <div class="order-row" data-index="${i}">
      <span class="order-idx mono">${pad(i + 1)}</span>
      <span class="order-main">
        <span class="order-game">${esc(entry.game)}</span>
        <span class="order-name">${esc(entry.item || entry.game)}</span>
      </span>
      <span class="order-btns">
        <button class="mini" type="button" data-act="up" ${i === 0 ? 'disabled' : ''} title="${esc(t('Выше'))}" aria-label="${esc(t('Выше'))}"><svg class="ord-ico" viewBox="0 0 14 14" aria-hidden="true"><path d="M2.5 9 L7 4.5 L11.5 9"/></svg></button>
        <button class="mini" type="button" data-act="down" ${i === draft.entries.length - 1 ? 'disabled' : ''} title="${esc(t('Ниже'))}" aria-label="${esc(t('Ниже'))}"><svg class="ord-ico" viewBox="0 0 14 14" aria-hidden="true"><path d="M2.5 5 L7 9.5 L11.5 5"/></svg></button>
        <button class="mini mini--danger" type="button" data-act="remove" title="${esc(t('Убрать'))}" aria-label="${esc(t('Убрать'))}"><svg class="ord-ico" viewBox="0 0 14 14" aria-hidden="true"><path d="M3.5 3.5 L10.5 10.5 M10.5 3.5 L3.5 10.5"/></svg></button>
      </span>
    </div>`).join('');
}

function toggleProfileEntry(gameName, itemName) {
  const draft = state.profileDraft;
  if (!draft) return;
  const key = `${gameName}\u0000${itemName}`;
  const index = draft.entries.findIndex(entry => profileEntryKey(entry) === key);
  if (index >= 0) draft.entries.splice(index, 1);
  else draft.entries.push({ game: gameName, item: itemName });
  renderProfileEditor();
}

function moveProfileEntry(index, delta) {
  const draft = state.profileDraft;
  if (!draft) return;
  const target = index + delta;
  if (target < 0 || target >= draft.entries.length) return;
  const [entry] = draft.entries.splice(index, 1);
  draft.entries.splice(target, 0, entry);
  renderProfileEditor();
}

async function saveProfileDraft() {
  const draft = state.profileDraft;
  if (!draft) return;
  draft.name = $('prof-name').value.trim();

  const result = await api.saveProfile({ id: draft.id, name: draft.name, entries: draft.entries });
  if (!result || !result.ok) {
    toast(result && result.error ? t(result.error, result.errorVars) : t('Ошибка'));
    return;
  }
  state.profiles = result.profiles || state.profiles;
  const saved = state.profiles.find(p => p.id === result.id);
  if (saved) loadProfile(saved.id);
  else renderProfiles();
  refreshAll();
  toast(t('Профиль сохранён'));
}

async function deleteProfileDraft() {
  const draft = state.profileDraft;
  if (!draft || !draft.id) return;
  const ok = await confirmAction(
    t('УДАЛИТЬ ПРОФИЛЬ?'),
    t('«{name}» исчезнет из списка профилей. Игры и пункты не затрагиваются.', { name: draft.name })
  );
  if (!ok) return;

  const result = await api.deleteProfile(draft.id);
  if (!result || !result.ok) { toast(result && result.error ? t(result.error, result.errorVars) : t('Ошибка')); return; }
  state.profiles = result.profiles || [];
  state.profileDraft = null;
  ensureProfileDraft();
  renderProfiles();
  refreshAll();
  toast(t('Профиль удалён'));
}

async function launchProfile(id) {
  if (state.busy) return;
  const profile = state.profiles.find(p => p.id === id);
  if (!profile) { toast(t('Сначала сохраните профиль')); return; }

  state.busy = true;
  updateStatus();
  pushLog(t('=== Профиль «{name}» — старт ===', { name: profile.name }), 'head');

  try {
    const result = await api.launchProfile(id);
    if (result.running) {
      state.running = result.running;
      state.runningAt = Date.now();
    }
    toast(result.ok ? t('Запущено пунктов: {n}', { n: result.launched }) : t('Профиль ничего не запустил'));
  } catch (err) {
    pushLog(`[ERR] ${err.message}`, 'err');
    toast(t('Ошибка запуска'));
  } finally {
    state.busy = false;
    updateStatus();
    renderCatalog();
  }
}

/* ------------------------------------------------------------------ */
/* argument presets                                                    */
/* ------------------------------------------------------------------ */

function renderPresets() {
  document.querySelectorAll('[data-presets]').forEach(box => {
    const target = box.dataset.presets;
    box.innerHTML = PRESETS.map((preset, i) =>
      `<button class="preset" type="button" data-preset="${i}" title="${esc(t(preset.tip))}">${esc(t(preset.label))}</button>`
    ).join('');
    syncPresetState(target);
  });
}

function presetTokens(index) {
  return PRESETS[index].args.split(/\s+/).filter(Boolean);
}

function syncPresetState(targetId) {
  const input = $(targetId);
  if (!input) return;
  const current = input.value.trim().split(/\s+/).filter(Boolean);
  document.querySelectorAll(`[data-presets="${targetId}"] .preset`).forEach(button => {
    const tokens = presetTokens(Number(button.dataset.preset));
    button.classList.toggle('is-on', tokens.length > 0 && tokens.every(token => current.includes(token)));
  });
}

function applyPreset(targetId, index) {
  const input = $(targetId);
  if (!input) return;
  const tokens = presetTokens(index);
  const current = input.value.trim().split(/\s+/).filter(Boolean);
  const hasAll = tokens.every(token => current.includes(token));
  const next = hasAll
    ? current.filter(token => !tokens.includes(token))
    : [...current, ...tokens.filter(token => !current.includes(token))];

  input.value = next.join(' ');
  syncPresetState(targetId);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

/* ------------------------------------------------------------------ */
/* data block (export / import)                                        */
/* ------------------------------------------------------------------ */

function renderDataBlock() {
  const totalItems = state.games.reduce((n, g) => n + g.items.length, 0);
  const totalSeconds = state.games.reduce((n, g) => n + gameSeconds(g), 0);

  $('data-games').textContent = state.games.length;
  $('data-hours').textContent = fmtSpan(totalSeconds);
  const dir = $('data-dir');
  dir.textContent = state.dataDir || '—';
  dir.title = state.dataDir || '';
  $('set-items').textContent = totalItems;
}

/* ------------------------------------------------------------------ */
/* first-run setup                                                     */
/* ------------------------------------------------------------------ */

async function runSetup() {
  const screen = $('setup-screen');
  screen.classList.remove('hidden');
  $('setup-done').disabled = true;
  $('setup-done').textContent = t('ПОДОЖДИТЕ…');
  $('setup-fill').style.width = '12%';
  $('setup-status').textContent = t('СКАНИРОВАНИЕ ДИСКА…');
  $('setup-list').innerHTML = '';

  try {
    const result = await api.runSetup();
    $('setup-list').innerHTML = result.checks.map(check => `
      <div class="setup-item ${check.state}">
        <span class="mark"></span>
        <div>
          <strong>${esc(check.name)}</strong>
          <span>${esc(check.detail)} · ${esc(shortPath(check.path))}</span>
        </div>
        <span class="state">${check.state === 'ok' ? 'OK' : 'MISS'}</span>
      </div>`).join('');

    $('setup-status').textContent = t('НАЙДЕНО {ok} ИЗ {total} · КОНФИГ СОХРАНЁН', { ok: result.ok, total: result.total });
    $('setup-fill').style.width = '100%';
    state.games = result.games || [];
    state.current = '';
    refreshAll();
    loadEditGame(state.games[0] ? state.games[0].name : '');
  } catch (err) {
    $('setup-status').textContent = t('ОШИБКА: {message}', { message: String(err.message).toUpperCase() });
    $('setup-fill').style.width = '100%';
  }

  $('setup-done').disabled = false;
  $('setup-done').textContent = t('ВОЙТИ В БИБЛИОТЕКУ →');
}

/* ------------------------------------------------------------------ */
/* onboarding wizard — first run / settings reset                      */
/* ------------------------------------------------------------------ */

const WZ_LANGS = [
  { id: 'ru', title: 'Русский' },
  { id: 'en', title: 'English' },
  { id: 'zh', title: '中文' }
];

const WZ_APPS = [
  { id: 'wechat', name: 'WeChat' },
  { id: 'qq', name: 'QQ' },
  { id: 'discord', name: 'Discord' },
  { id: 'teamspeak', name: 'TeamSpeak' },
  { id: 'mumble', name: 'Mumble' },
  { id: 'kook', name: 'KOOK' },
  { id: 'kakaotalk', name: 'KakaoTalk' },
  { id: 'line', name: 'LINE' },
  { id: 'telegram', name: 'Telegram' }
];

const WZ_STEP_NAMES = ['ЯЗЫК', 'ИГРЫ', 'СВЯЗЬ', 'ФИНИШ'];

const WZ_META = [
  {
    title: 'ЯЗЫК ИНТЕРФЕЙСА',
    text: 'Выберите язык, на котором будет говорить лаунчер. Мастер переключится сразу — вы увидите результат.',
    extra: ''
  },
  {
    title: 'STEAM И СВОИ ИГРЫ',
    text: 'Наполните библиотеку за пару кликов: Steam-игры добавляются через steam:// (безопасно для VAC), свои — по пути к .exe.',
    extra: ''
  },
  {
    title: 'СВЯЗЬ И УТИЛИТЫ',
    text: 'Лаунчер проверит стандартные папки, AppData и ярлыки на рабочем столе. Найденные программы отмечены — остальные можно выбрать вручную.',
    extra: ''
  },
  {
    title: 'ПОЧТИ ГОТОВО',
    text: 'Проверьте итог и выберите, что создать для быстрого доступа. Всё это можно поменять позже в разделе «СИСТЕМА».',
    extra: ''
  }
];

function flagSvg(id) {
  if (id === 'ru') {
    return '<svg viewBox="0 0 30 20" aria-hidden="true"><rect width="30" height="20" fill="#FFFFFF"/><rect y="6.67" width="30" height="6.66" fill="#2B5BD7"/><rect y="13.33" width="30" height="6.67" fill="#E0322B"/></svg>';
  }
  if (id === 'zh') {
    return '<svg viewBox="0 0 30 20" aria-hidden="true"><rect width="30" height="20" fill="#DE2910"/><path d="M6 3.2 L7.1 6.3 L10.3 6.3 L7.7 8.2 L8.8 11.4 L6 9.4 L3.2 11.4 L4.3 8.2 L1.7 6.3 L4.9 6.3 Z" fill="#FFDE00"/><circle cx="11.6" cy="3" r="1.05" fill="#FFDE00"/><circle cx="13.1" cy="5.3" r="1.05" fill="#FFDE00"/><circle cx="13.1" cy="8.1" r="1.05" fill="#FFDE00"/><circle cx="11.6" cy="10.2" r="1.05" fill="#FFDE00"/></svg>';
  }
  return '<svg viewBox="0 0 30 20" aria-hidden="true"><rect width="30" height="20" fill="#012169"/><path d="M0 0 L30 20 M30 0 L0 20" stroke="#FFFFFF" stroke-width="4"/><path d="M0 0 L30 20 M30 0 L0 20" stroke="#C8102E" stroke-width="2"/><path d="M15 0 V20 M0 10 H30" stroke="#FFFFFF" stroke-width="6"/><path d="M15 0 V20 M0 10 H30" stroke="#C8102E" stroke-width="3.2"/></svg>';
}

function wzCheckIcon() {
  return '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2.5 7.5 L5.5 10.5 L11.5 3.5" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>';
}

function newWizardState() {
  return {
    active: false,
    step: 0,
    language: 'ru',
    steamBusy: false,
    steamResult: null,
    ownBusy: false,
    ownResult: null,
    addedNames: [],
    apps: null,
    appPath: {},
    appManual: {},
    appChecked: {},
    scanning: false,
    options: { desktop: true, startMenu: true, taskbar: false, autostart: false },
    finishing: false
  };
}

state.wizard = newWizardState();

function wizardSteamMessage() {
  const wz = state.wizard;
  if (wz.steamBusy) return t('СКАНИРОВАНИЕ STEAM…');
  const r = wz.steamResult;
  if (!r) return '';
  if (r.kind === 'none') return t('Steam не найден или библиотека пуста.');
  if (r.kind === 'added') {
    return r.added
      ? t('Найдено игр: {total} · добавлено: {added}', { total: r.total, added: r.added })
      : t('Найдено игр: {total} · все уже в картотеке', { total: r.total });
  }
  if (r.kind === 'error') return t('Ошибка: {message}', { message: r.message || '' });
  return '';
}

function wizardOwnMessage() {
  const wz = state.wizard;
  if (wz.ownBusy) return t('ВЫБОР ФАЙЛОВ…');
  const r = wz.ownResult;
  if (!r) return '';
  if (r.kind === 'added') {
    const base = t('Добавлено игр: {added}', { added: r.added });
    return r.skipped ? `${base} · ${t('пропущено: {n}', { n: r.skipped })}` : base;
  }
  if (r.kind === 'error') return t('Ошибка: {message}', { message: r.message || '' });
  return '';
}

function renderWizard() {
  const wz = state.wizard;
  const shell = $('wizard');
  if (!shell) return;
  if (!wz.active) { shell.classList.add('hidden'); return; }
  shell.classList.remove('hidden');

  const lang = state.settings.language || 'ru';
  const meta = WZ_META[wz.step] || WZ_META[0];

  $('wz-tag').textContent = t('МАСТЕР НАСТРОЙКИ');
  $('wz-count').textContent = t('ШАГ {n} / {total}', { n: pad(wz.step + 1), total: '04' });
  $('wz-num').textContent = pad(wz.step + 1);
  $('wz-title').textContent = t(meta.title);
  $('wz-text').textContent = t(meta.text);
  $('wz-extra').textContent = meta.extra ? t(meta.extra) : '';

  $('wz-steps').innerHTML = WZ_STEP_NAMES.map((name, i) => `
    <li class="wz-step ${i === wz.step ? 'is-active' : ''} ${i < wz.step ? 'is-done' : ''}">
      <span class="wz-step-num mono">${i < wz.step ? '&#10003;' : pad(i + 1)}</span>
      <span class="wz-step-name">${esc(t(name))}</span>
    </li>`).join('');
  $('wz-progress').style.width = `${((wz.step + 1) / WZ_STEP_NAMES.length) * 100}%`;

  $('wz-back').textContent = t('НАЗАД');
  $('wz-back').classList.toggle('hidden', wz.step === 0);
  $('wz-next').textContent = t('ДАЛЕЕ');
  $('wz-next').classList.toggle('hidden', wz.step === 3);
  $('wz-finish').textContent = wz.finishing ? t('СОХРАНЕНИЕ…') : t('НАЧАТЬ ИСПОЛЬЗОВАНИЕ');
  $('wz-finish').classList.toggle('hidden', wz.step !== 3);
  $('wz-finish').disabled = wz.finishing;
  $('wz-foot-note').textContent = `GAME LAUNCHER · v${state.version}`;

  const content = $('wz-content');
  let html = '';

  if (wz.step === 0) {
    html = `
      <div class="wz-langs">
        ${WZ_LANGS.map(item => `
          <button class="wz-lang ${lang === item.id ? 'is-on' : ''}" type="button" data-wz-lang="${item.id}">
            <span class="wz-flag">${flagSvg(item.id)}</span>
            <span class="wz-lang-name">${esc(item.title)}</span>
            <span class="wz-lang-sub mono">${item.id.toUpperCase()} · ${esc(t('ИНТЕРФЕЙС И ЖУРНАЛ'))}</span>
          </button>`).join('')}
      </div>
      <p class="wz-hint mono">${esc(t('Язык можно сменить в любой момент в разделе «СИСТЕМА».'))}</p>`;
  } else if (wz.step === 1) {
    const steamMsg = wizardSteamMessage();
    const ownMsg = wizardOwnMessage();
    html = `
      <div class="wz-cards">
        <article class="wz-card">
          <span class="wz-card-idx mono">01 / STEAM</span>
          <h3>${esc(t('ИМПОРТ STEAM'))}</h3>
          <p>${esc(t('Найдёт установленные игры в библиотеках Steam и добавит их в картотеку. Запуск — через steam://, античит не против.'))}</p>
          <button class="wz-card-btn" id="wz-steam" type="button" ${wz.steamBusy ? 'disabled' : ''}>${esc(wz.steamBusy ? t('СКАНИРОВАНИЕ STEAM…') : t('ИМПОРТИРОВАТЬ STEAM ИГРЫ'))}</button>
          <div class="wz-card-status mono ${wz.steamResult ? 'is-filled' : ''}">${esc(steamMsg)}</div>
        </article>
        <article class="wz-card">
          <span class="wz-card-idx mono">02 / EXE</span>
          <h3>${esc(t('СВОИ ИГРЫ'))}</h3>
          <p>${esc(t('Откроется окно выбора: отметьте один или сразу несколько .exe — каждый станет игрой в картотеке.'))}</p>
          <button class="wz-card-btn" id="wz-own" type="button" ${wz.ownBusy ? 'disabled' : ''}>${esc(wz.ownBusy ? t('ВЫБОР ФАЙЛОВ…') : t('ДОБАВИТЬ СВОИ ИГРЫ'))}</button>
          <div class="wz-card-status mono ${wz.ownResult ? 'is-filled' : ''}">${esc(ownMsg)}</div>
        </article>
      </div>
      ${wz.addedNames.length ? `
        <div class="wz-added">
          <span class="label">${esc(t('ДОБАВЛЕНО В КАРТОТЕКУ'))}</span>
          <div class="wz-added-list">${wz.addedNames.map(name => `<span class="wz-chip mono">${esc(name)}</span>`).join('')}</div>
        </div>` : ''}`;
  } else if (wz.step === 2) {
    const foundCount = WZ_APPS.filter(app => wz.appPath[app.id]).length;
    const line = wz.scanning
      ? t('СКАНИРОВАНИЕ ПАПОК И ЯРЛЫКОВ…')
      : t('НАЙДЕНО ПРОГРАММ: {n} ИЗ {total}', { n: foundCount, total: WZ_APPS.length });
    html = `
      <div class="wz-scan-line mono ${wz.scanning ? 'is-scanning' : ''}">
        <span class="wz-scan-dot"></span>${esc(line)}
      </div>
      <div class="wz-apps">
        ${WZ_APPS.map((app, i) => {
          const file = wz.appPath[app.id] || '';
          const checked = !!wz.appChecked[app.id];
          const manual = !!(wz.appManual && wz.appManual[app.id]);
          const status = file ? (manual ? t('ВЫБРАНО ВРУЧНУЮ') : t('НАЙДЕНО')) : t('НЕ НАЙДЕНО');
          return `
            <div class="wz-app ${checked ? 'is-on' : ''} ${file ? 'is-found' : ''}" data-app="${app.id}">
              <button class="wz-app-check" type="button" data-act="check" role="checkbox" aria-checked="${checked}" aria-label="${esc(app.name)}"><span class="wz-box">${checked ? '&#10003;' : ''}</span></button>
              <span class="wz-app-idx mono">${pad(i + 1)}</span>
              <span class="wz-app-main">
                <span class="wz-app-name">${esc(app.name)}</span>
                <span class="wz-app-path mono">${esc(file || t('путь не найден'))}</span>
              </span>
              <span class="wz-app-state mono ${file ? 'is-ok' : ''}">${file ? wzCheckIcon() : ''}${esc(status)}</span>
              <button class="mini wz-app-browse" type="button" data-act="browse">${esc(t('ОБЗОР'))}</button>
            </div>`;
        }).join('')}
      </div>
      <p class="wz-hint mono">${esc(t('Отмеченные программы с известным путём станут играми в картотеке.'))}</p>`;
  } else {
    const opts = wz.options;
    const picked = WZ_APPS.filter(app => wz.appChecked[app.id] && wz.appPath[app.id]).length;
    const langTitle = (WZ_LANGS.find(item => item.id === lang) || WZ_LANGS[0]).title;
    const optionRows = [
      { key: 'desktop', title: 'СОЗДАТЬ ЯРЛЫК НА РАБОЧЕМ СТОЛЕ', sub: 'Быстрый запуск с рабочего стола' },
      { key: 'startMenu', title: 'ДОБАВИТЬ В МЕНЮ «ПУСК»', sub: 'Появится в списке программ Windows' },
      { key: 'taskbar', title: 'ДОБАВИТЬ НА ПАНЕЛЬ ЗАДАЧ', sub: 'Закрепит значок лаунчера на панели задач' },
      { key: 'autostart', title: 'ЗАПУСКАТЬ ВМЕСТЕ СО СТАРТОМ СИСТЕМЫ', sub: 'Лаунчер будет стартовать свёрнутым при входе в Windows' }
    ];
    html = `
      <div class="wz-finish-grid">
        <div class="wz-summary">
          <div class="wz-sum-row"><span class="label">${esc(t('ЯЗЫК'))}</span><b>${esc(langTitle)}</b></div>
          <div class="wz-sum-row"><span class="label">${esc(t('ИГР В КАРТОТЕКЕ'))}</span><b class="mono">${pad(state.games.length)}</b></div>
          <div class="wz-sum-row"><span class="label">${esc(t('ПРОГРАММ СВЯЗИ'))}</span><b class="mono">${pad(picked)}</b></div>
        </div>
        <div class="wz-opts">
          ${optionRows.map(row => `
            <button class="wz-opt ${opts[row.key] ? 'is-on' : ''}" type="button" data-opt="${row.key}" role="checkbox" aria-checked="${!!opts[row.key]}">
              <span class="wz-box">${opts[row.key] ? '&#10003;' : ''}</span>
              <span class="wz-opt-main">
                <b>${esc(t(row.title))}</b>
                <i class="mono">${esc(t(row.sub))}</i>
              </span>
            </button>`).join('')}
        </div>
      </div>`;
  }

  content.innerHTML = html;
}

function openWizard() {
  state.wizard = newWizardState();
  state.wizard.active = true;
  state.wizard.language = state.settings.language || 'ru';
  state.wizard.options.autostart = !!state.settings.autostart;
  renderWizard();
}

function closeWizard() {
  state.wizard.active = false;
  $('wizard').classList.add('hidden');
}

function wizardGo(step) {
  const wz = state.wizard;
  const next = Math.max(0, Math.min(3, Number(step)));
  if (!Number.isFinite(next) || next === wz.step) return;
  wz.step = next;
  renderWizard();
  if (next === 2) ensureAppsScanned();
}

async function setWizardLanguage(language) {
  if (!['ru', 'en', 'zh'].includes(language)) return;
  state.wizard.language = language;
  await setLanguage(language);
  renderWizard();
}

async function ensureAppsScanned() {
  const wz = state.wizard;
  if (wz.apps || wz.scanning) return;
  wz.scanning = true;
  if (wz.active) renderWizard();
  try {
    const result = await api.scanApps();
    const list = (result && result.apps) || [];
    wz.apps = list;
    wz.appPath = {};
    wz.appManual = {};
    wz.appChecked = {};
    list.forEach(app => {
      wz.appPath[app.id] = app.path;
      wz.appChecked[app.id] = true;
    });
  } catch (_) {
    wz.apps = [];
  }
  wz.scanning = false;
  if (state.wizard === wz && wz.active) renderWizard();
}

async function wizardImportSteam() {
  const wz = state.wizard;
  if (wz.steamBusy) return;
  wz.steamBusy = true;
  wz.steamResult = null;
  renderWizard();
  try {
    const found = await api.steamScan();
    const list = Array.isArray(found) ? found : [];
    if (!list.length) {
      wz.steamResult = { kind: 'none' };
    } else {
      const names = list.map(app => `${app.name} [${app.appid}]`);
      const result = await api.importSteam(names);
      if (result && result.ok) {
        state.games = result.games || state.games;
        const added = Number(result.added) || 0;
        wz.steamResult = { kind: 'added', total: list.length, added };
        if (added) {
          const fresh = (result.games || []).slice(-added).map(game => game.name);
          wz.addedNames.push(...fresh);
        }
        refreshAll();
      } else {
        wz.steamResult = { kind: 'error', message: (result && result.error) || '' };
      }
    }
  } catch (err) {
    wz.steamResult = { kind: 'error', message: String((err && err.message) || err) };
  }
  wz.steamBusy = false;
  if (state.wizard === wz && wz.active) renderWizard();
}

async function wizardAddOwn() {
  const wz = state.wizard;
  if (wz.ownBusy) return;
  wz.ownBusy = true;
  wz.ownResult = null;
  renderWizard();
  try {
    const paths = await api.pickFiles();
    if (Array.isArray(paths) && paths.length) {
      const result = await api.importExecutables(paths);
      if (result && result.ok) {
        state.games = result.games || state.games;
        const added = Number(result.added) || 0;
        wz.ownResult = { kind: 'added', added, skipped: Number(result.skipped) || 0 };
        if (added) {
          const fresh = (result.games || []).slice(-added).map(game => game.name);
          wz.addedNames.push(...fresh);
        }
        refreshAll();
      } else {
        wz.ownResult = { kind: 'error', message: (result && result.error) || '' };
      }
    }
  } catch (err) {
    wz.ownResult = { kind: 'error', message: String((err && err.message) || err) };
  }
  wz.ownBusy = false;
  if (state.wizard === wz && wz.active) renderWizard();
}

async function wizardBrowseApp(id) {
  if (!WZ_APPS.some(app => app.id === id)) return;
  const file = await api.pickFile();
  if (!file) return;
  const wz = state.wizard;
  wz.appPath[id] = file;
  wz.appManual[id] = true;
  wz.appChecked[id] = true;
  renderWizard();
}

async function wizardFinish() {
  const wz = state.wizard;
  if (wz.finishing) return;
  wz.finishing = true;
  renderWizard();

  const apps = WZ_APPS
    .filter(app => wz.appChecked[app.id] && wz.appPath[app.id])
    .map(app => ({ name: app.name, path: wz.appPath[app.id] }));
  const payload = {
    apps,
    shortcuts: {
      desktop: !!wz.options.desktop,
      startMenu: !!wz.options.startMenu,
      taskbar: !!wz.options.taskbar
    },
    autostart: !!wz.options.autostart
  };

  try {
    const result = await api.finishWizard(payload);
    if (result && result.ok) {
      state.games = result.games || state.games;
      if (result.settings) state.settings = { ...state.settings, ...result.settings };
      wz.finishing = false;
      closeWizard();
      applySettings();
      refreshAll();
      if (!state.editGame) loadEditGame(state.games[0] ? state.games[0].name : '');
      const sc = result.shortcuts || {};
      if (payload.shortcuts.taskbar && !sc.taskbarPinned) {
        toast(t('Мастер завершён, но Windows не закрепил значок на панели задач автоматически. Правый клик по ярлыку «Game Launcher» → «Закрепить на панели задач».'), 9000);
      } else if (payload.shortcuts.taskbar && sc.taskbarPinned && !sc.taskbarAlready) {
        toast(t('Мастер завершён — значок закреплён на панели задач'), 3600);
      } else {
        toast(t('Мастер завершён — лаунчер готов к работе'));
      }
    } else {
      wz.finishing = false;
      renderWizard();
      toast(t('Не удалось завершить мастер'));
    }
  } catch (err) {
    wz.finishing = false;
    renderWizard();
    toast(t('Ошибка: {message}', { message: String((err && err.message) || err) }));
  }
}

function bindWizardEvents() {
  $('wz-content').addEventListener('click', event => {
    const langButton = event.target.closest('[data-wz-lang]');
    if (langButton) {
      pulse(langButton);
      setWizardLanguage(langButton.dataset.wzLang);
      return;
    }
    if (event.target.closest('#wz-steam')) { wizardImportSteam(); return; }
    if (event.target.closest('#wz-own')) { wizardAddOwn(); return; }
    const appRow = event.target.closest('.wz-app');
    if (appRow) {
      const id = appRow.dataset.app;
      const actButton = event.target.closest('[data-act]');
      if (actButton && actButton.dataset.act === 'browse') { wizardBrowseApp(id); return; }
      const wz = state.wizard;
      wz.appChecked[id] = !wz.appChecked[id];
      renderWizard();
      return;
    }
    const optRow = event.target.closest('[data-opt]');
    if (optRow) {
      const key = optRow.dataset.opt;
      if (Object.prototype.hasOwnProperty.call(state.wizard.options, key)) {
        state.wizard.options[key] = !state.wizard.options[key];
        renderWizard();
      }
    }
  });

  $('wz-back').addEventListener('click', () => wizardGo(state.wizard.step - 1));
  $('wz-next').addEventListener('click', () => wizardGo(state.wizard.step + 1));
  $('wz-finish').addEventListener('click', () => wizardFinish());
}

/* ------------------------------------------------------------------ */
/* credits, project links, update checker, taskbar pin                 */
/* ------------------------------------------------------------------ */

function applyUpdateResult(result) {
  if (result !== undefined) state.update.result = result;
  state.update.checking = false;
  renderUpdateUI();
}

function renderUpdateUI() {
  const line = $('update-line');
  if (!line) return;
  const res = state.update.result;
  const checking = !!state.update.checking;
  const checkBtn = $('btn-check-update');
  if (checkBtn) {
    checkBtn.disabled = checking;
    checkBtn.textContent = checking ? t('ПРОВЕРКА…') : t('ПРОВЕРИТЬ ОБНОВЛЕНИЯ');
  }

  let text = t('ПРОВЕРКА ОБНОВЛЕНИЙ…');
  if (checking) text = t('ПРОВЕРКА ОБНОВЛЕНИЙ…');
  else if (res) {
    if (!res.ok) text = t('Не удалось проверить обновления');
    else if (res.update) text = t('Доступна новая версия: {version}', { version: res.latest });
    else text = t('Установлена последняя версия: {version}', { version: res.latest || state.version });
  }
  line.textContent = text;
  line.classList.toggle('is-warn', !!(res && res.ok && res.update));
  line.classList.toggle('is-err', !!(res && !res.ok));

  const release = res && res.ok && res.update ? res.release : null;
  const banner = $('update-banner');
  if (banner) {
    const show = !!(release && !state.update.dismissed && !state.wizard.active);
    banner.classList.toggle('hidden', !show);
    if (release) {
      $('update-banner-ver').textContent = `v${release.version}`;
      $('update-banner-text').textContent = t('ДОСТУПНА НОВАЯ ВЕРСИЯ');
    }
  }
}

async function checkUpdates(manual) {
  if (state.update.checking) return;
  state.update.checking = true;
  renderUpdateUI();
  let res = null;
  try { res = await api.checkUpdates(); } catch (_) { res = { ok: false }; }
  state.update.checking = false;
  if (res && res.ok && res.update) state.update.dismissed = false;
  applyUpdateResult(res);
  if (manual) {
    if (!res || !res.ok) toast(t('Не удалось проверить обновления'), 4200);
    else if (res.update) toast(t('Доступна новая версия: {version}', { version: res.latest }), 4200);
    else toast(t('Установлена последняя версия: {version}', { version: res.latest || state.version }), 3200);
  }
}

function downloadUpdate() {
  const res = state.update.result;
  const release = res && res.ok && res.update ? res.release : null;
  if (!release) { toast(t('Обновлений пока нет')); return; }
  const url = release.downloadUrl || release.pageUrl || state.project.githubReleases;
  api.openExternal(url);
}

async function pinTaskbarNow() {
  const btn = $('btn-pin-taskbar');
  if (btn) btn.disabled = true;
  try {
    const res = await api.pinTaskbar();
    if (res && res.ok) {
      toast(res.already ? t('Лаунчер уже закреплён на панели задач') : t('Значок закреплён на панели задач'), 4000);
    } else {
      toast(t('Не удалось закрепить на панели задач. Попробуйте вручную: правый клик по ярлыку «Game Launcher» → «Закрепить на панели задач».'), 9000);
    }
  } catch (_) {
    toast(t('Не удалось закрепить на панели задач'), 5000);
  }
  if (btn) btn.disabled = false;
}

/* Settings reset + manual wizard replay */
async function resetSettingsToDefaults() {
  const ok = await confirmAction(
    t('СБРОСИТЬ НАСТРОЙКИ?'),
    t('Тема, язык, масштаб, трей и автозапуск вернутся к значениям по умолчанию. Игры, часы и профили останутся на месте. После сброса откроется мастер настройки.')
  );
  if (!ok) return;
  const result = await api.resetSettings();
  if (!result || !result.ok) { toast(t('Ошибка')); return; }
  state.settings = { ...state.settings, ...(result.settings || {}) };
  state.query = '';
  state.filter = 'all';
  state.showHidden = false;
  $('cat-search').value = '';
  applySettings();
  relocalizeDynamic();
  refreshAll();
  toast(t('Настройки сброшены'));
  openWizard();
}


/* ------------------------------------------------------------------ */
/* theme / settings                                                    */
/* ------------------------------------------------------------------ */

function applySettings() {
  const s = state.settings;
  const theme = s.theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = theme;
  document.documentElement.classList.toggle('no-transitions', !s.transitions);

  window.I18N.setLang(s.language);
  window.I18N.localizeDom(document);

  $('theme-glyph').textContent = theme === 'dark' ? 'DARK' : 'LIGHT';
  $('tel-theme').textContent = theme.toUpperCase();
  $('set-transitions').checked = !!s.transitions;
  $('set-tray').checked = !!s.tray;
  $('set-autostart').checked = !!s.autostart;
  $('scale-value').textContent = `${s.scale}%`;
  $('cat-sort').value = s.sort || 'order';
  $('cat-hidden').classList.toggle('is-on', state.showHidden);

  document.querySelectorAll('[data-set-theme]').forEach(button => {
    button.classList.toggle('is-active', button.dataset.setTheme === theme);
  });
  document.querySelectorAll('[data-set-lang]').forEach(button => {
    button.classList.toggle('is-active', button.dataset.setLang === s.language);
  });
  document.querySelectorAll('[data-filter]').forEach(button => {
    button.classList.toggle('is-on', button.dataset.filter === state.filter);
  });
}

/* Re-render every dynamic piece after a language or theme change. */
function relocalizeDynamic() {
  hideTip();
  renderPresets();
  refreshAll();
  if (state.editGame) loadEditGame(state.editGame);
  renderProfiles();
  updateNewPreview();
  updateItemPreview();
  relocalizeLog();
  if (state.wizard.active) renderWizard();
  renderUpdateUI();
  if (!$('running-screen').classList.contains('hidden')) { /* list is rebuilt on open */ }
}

async function toggleTheme(force) {
  state.settings.theme = force || (state.settings.theme === 'dark' ? 'light' : 'dark');
  applySettings();
  updateStatus();
  const result = await api.setTheme(state.settings.theme);
  if (result && result.settings) state.settings = result.settings;
  applySettings();
}

async function setLanguage(language) {
  const result = await api.setLanguage(language);
  if (result && result.settings) state.settings = result.settings;
  applySettings();
  relocalizeDynamic();
}

async function setScale(value) {
  const result = await api.setScale(value);
  if (result && result.settings) state.settings = result.settings;
  $('scale-value').textContent = `${state.settings.scale}%`;
}

/* ------------------------------------------------------------------ */
/* events                                                              */
/* ------------------------------------------------------------------ */

function focusSearch() {
  const input = $('cat-search');
  input.focus();
  input.select();
}

function clearSearch() {
  state.query = '';
  $('cat-search').value = '';
  $('cat-search-clear').classList.add('hidden');
  refreshAll();
}

function bindEvents() {
  /* window */
  $('btn-min').addEventListener('click', () => api.minimize());
  $('btn-max').addEventListener('click', () => api.maximize());
  $('btn-close').addEventListener('click', () => api.close());
  $('btn-theme').addEventListener('click', () => toggleTheme());

  api.onWindowState(maximized => {
    $('btn-max').textContent = maximized ? '❐' : '□';
  });
  api.onLog(line => pushLog(line));
  if (api.onUpdateResult) api.onUpdateResult(result => applyUpdateResult(result));

  if (api.onRunning) api.onRunning(payload => {
    state.running = payload || { sessions: [], games: [] };
    state.runningAt = Date.now();
    renderCatalog();
    updateStatus();
  });

  if (api.onTrayLaunch) api.onTrayLaunch(() => { goView('library'); launch(); });

  /* navigation */
  $('nav').addEventListener('click', event => {
    const tab = event.target.closest('.nav-tab');
    if (tab) goView(tab.dataset.view);
  });

  /* catalog */
  $('game-list').addEventListener('click', event => {
    const row = event.target.closest('.game-row');
    if (!row) return;
    pulse(row);
    if (row.dataset.game !== state.current) selectGame(row.dataset.game);
  });

  $('cat-search').addEventListener('input', () => {
    state.query = $('cat-search').value;
    $('cat-search-clear').classList.toggle('hidden', !state.query);
    refreshAll();
  });
  $('cat-search-clear').addEventListener('click', () => {
    clearSearch();
    $('cat-search').focus();
  });

  document.querySelectorAll('[data-filter]').forEach(button => {
    button.addEventListener('click', () => {
      state.filter = button.dataset.filter;
      document.querySelectorAll('[data-filter]').forEach(other => {
        other.classList.toggle('is-on', other === button);
      });
      refreshAll();
    });
  });

  $('cat-hidden').addEventListener('click', () => {
    state.showHidden = !state.showHidden;
    $('cat-hidden').classList.toggle('is-on', state.showHidden);
    refreshAll();
  });

  $('cat-sort').addEventListener('change', async () => {
    state.settings.sort = $('cat-sort').value;
    refreshAll();
    const result = await api.setSort(state.settings.sort);
    if (result && result.settings) state.settings = { ...state.settings, ...result.settings };
  });

  $('btn-add').addEventListener('click', () => {
    setPanel('p-new');
    goView('manage');
  });

  $('btn-add-item').addEventListener('click', () => {
    setPanel('p-item');
    goView('manage');
  });

  $('btn-hide-current').addEventListener('click', () => {
    pulse($('btn-hide-current'));
    toggleHiddenCurrent();
  });

  $('btn-edit-current').addEventListener('click', () => {
    pulse($('btn-edit-current'));
    loadEditGame(state.current);
    setPanel('p-edit');
    goView('manage');
  });

  /* items */
  $('item-list').addEventListener('click', event => {
    const row = event.target.closest('.item-row');
    if (!row) return;
    const index = Number(row.dataset.index);

    if (event.ctrlKey || event.metaKey) {
      pulse(row);
      launchIndices([index]);
      return;
    }

    if (state.selected.has(index)) state.selected.delete(index);
    else state.selected.add(index);

    const on = state.selected.has(index);
    row.classList.toggle('is-on', on);
    row.querySelector('.item-box').innerHTML = on ? '&#10003;' : '';
    pulse(row);
    updateStatus();
  });

  $('btn-all').addEventListener('click', () => {
    state.selected = new Set(currentGame().items.map((_, i) => i));
    renderItems();
    updateStatus();
  });

  $('btn-none').addEventListener('click', () => {
    state.selected = new Set();
    renderItems();
    updateStatus();
  });

  /* launch */
  $('btn-launch').addEventListener('click', launch);
  $('btn-stop').addEventListener('click', stopAll);
  $('btn-stop-2').addEventListener('click', stopAll);

  /* bottom status → open the running game in the library */
  $('bb-running').addEventListener('click', () => {
    const live = (state.running.games || [])[0];
    if (!live) { toast(t('Сейчас ничего не запущено')); return; }
    if (getGame(live.name)) {
      if (live.name !== state.current || !visibleEntries().some(e => e.game.name === live.name)) {
        state.query = '';
        $('cat-search').value = '';
        state.filter = 'all';
        state.showHidden = true;
        $('cat-hidden').classList.add('is-on');
        document.querySelectorAll('[data-filter]').forEach(b => b.classList.toggle('is-on', b.dataset.filter === 'all'));
      }
      selectGame(live.name);
      goView('library');
    }
  });

  /* journal */
  $('btn-log-clear').addEventListener('click', clearLog);
  $('btn-log-2').addEventListener('click', () => goView('journal'));

  $('btn-copy-errors').addEventListener('click', () => {
    const rows = [...$('log-list').querySelectorAll('.log-line.err')];
    if (!rows.length) { toast(t('Ошибок в журнале нет')); return; }
    const text = rows
      .map(row => `${row.querySelector('.log-time').textContent}  ${row.dataset.text || ''}`)
      .join('\r\n');
    api.copyText(text).then(() => toast(t('Скопировано ошибок: {n}', { n: rows.length })));
  });

  $('log-list').addEventListener('click', event => {
    const row = event.target.closest('.log-line.err');
    if (!row) return;
    if (event.target.closest('.log-copy')) return;
    copyLogRow(row, row.querySelector('.log-copy'));
  });

  /* config folder */
  ['btn-config', 'btn-config-2', 'btn-config-3'].forEach(id => {
    $(id).addEventListener('click', () => api.openConfigFolder());
  });

  /* manage tabs */
  document.querySelectorAll('.seg').forEach(seg => {
    seg.addEventListener('click', () => {
      pulse(seg);
      setPanel(seg.dataset.panel);
    });
  });

  /* live previews */
  ['new-game', 'new-item', 'new-path', 'new-args'].forEach(id => {
    $(id).addEventListener('input', updateNewPreview);
  });
  ['prog-name', 'prog-path', 'prog-args', 'prog-delay'].forEach(id => {
    $(id).addEventListener('input', updateItemPreview);
  });
  $('prog-game').addEventListener('change', () => {
    updateItemPreview();
    renderChain();
  });

  bindChainDrag();

  /* presets */
  document.querySelectorAll('[data-presets]').forEach(box => {
    box.addEventListener('click', event => {
      const button = event.target.closest('.preset');
      if (!button) return;
      applyPreset(box.dataset.presets, Number(button.dataset.preset));
    });
  });
  ['new-args', 'prog-args', 'edit-item-args'].forEach(id => {
    $(id).addEventListener('input', () => syncPresetState(id));
  });

  /* browse */
  $('new-browse').addEventListener('click', async () => {
    const file = await api.pickFile();
    if (file) { $('new-path').value = file; updateNewPreview(); }
  });
  $('prog-browse').addEventListener('click', async () => {
    const file = await api.pickFile();
    if (file) { $('prog-path').value = file; updateItemPreview(); }
  });
  $('edit-item-browse').addEventListener('click', async () => {
    const file = await api.pickFile();
    if (file) $('edit-item-path').value = file;
  });

  /* add game */
  $('new-add').addEventListener('click', async () => {
    const name = $('new-game').value.trim();
    const path = $('new-path').value.trim();
    if (!name || !path) { toast(t('Введите название и путь')); return; }

    const result = await api.addGame({
      name,
      itemName: $('new-item').value.trim() || name,
      path,
      args: $('new-args').value.trim(),
      isDefault: $('new-default').checked
    });

    if (await refreshAfterEdit(result, t('Игра «{name}» добавлена', { name }))) {
      ['new-game', 'new-item', 'new-path', 'new-args'].forEach(id => { $(id).value = ''; });
      updateNewPreview();
      loadEditGame(name);
    }
  });

  /* add item */
  $('prog-add').addEventListener('click', async () => {
    const name = $('prog-name').value.trim();
    const path = $('prog-path').value.trim();
    const game = $('prog-game').value;
    if (!name || !path || !game) { toast(t('Заполните название, игру и путь')); return; }

    const result = await api.addItem({
      game, name, path,
      args: $('prog-args').value.trim(),
      delay: $('prog-delay').value,
      isDefault: $('prog-default').checked
    });

    if (await refreshAfterEdit(result, t('«{item}» добавлен в «{game}»', { item: name, game }))) {
      ['prog-name', 'prog-path', 'prog-args'].forEach(id => { $(id).value = ''; });
      $('prog-delay').value = '0';
      $('prog-default').checked = false;
      updateItemPreview();
    }
  });

  /* edit panel — game */
  $('edit-game').addEventListener('change', () => loadEditGame($('edit-game').value));
  $('edit-hours').addEventListener('input', renderEditStats);
  $('edit-save').addEventListener('click', saveGameCard);
  $('edit-delete').addEventListener('click', deleteGameCard);

  $('edit-sigil').addEventListener('click', event => {
    const cell = event.target.closest('[data-cell]');
    if (cell) setSigilBit(Number(cell.dataset.cell));
  });
  $('sigil-invert').addEventListener('click', sigilInvert);
  $('sigil-mirror').addEventListener('click', sigilMirror);
  $('sigil-reset').addEventListener('click', sigilReset);

  /* edit panel — items */
  $('edit-item-new').addEventListener('click', () => openItemForm(-1));
  $('edit-item-cancel').addEventListener('click', closeItemForm);
  $('edit-item-save').addEventListener('click', saveItemForm);

  $('edit-items').addEventListener('click', event => {
    const row = event.target.closest('.edit-item-row');
    if (!row) return;
    const index = Number(row.dataset.index);
    const action = event.target.closest('[data-act]');

    if (action && action.dataset.act === 'delete') {
      deleteEditItem(index);
      return;
    }
    pulse(row);
    openItemForm(index);
  });

  /* profiles */
  $('profile-list').addEventListener('click', event => {
    const row = event.target.closest('.prof-row');
    if (!row) return;
    const id = row.dataset.profile;
    const launchButton = event.target.closest('[data-act="launch"]');
    if (launchButton) {
      event.stopPropagation();
      launchProfile(id);
      return;
    }
    pulse(row);
    loadProfile(id);
  });

  $('btn-prof-new').addEventListener('click', () => {
    newProfileDraft();
    $('prof-name').focus();
  });

  $('prof-avail').addEventListener('click', event => {
    const item = event.target.closest('.avail-item');
    if (!item) return;
    toggleProfileEntry(item.dataset.game, item.dataset.item);
  });

  $('prof-order').addEventListener('click', event => {
    const button = event.target.closest('[data-act]');
    if (!button) return;
    const row = button.closest('.order-row');
    if (!row) return;
    const index = Number(row.dataset.index);
    const act = button.dataset.act;
    if (act === 'up') moveProfileEntry(index, -1);
    else if (act === 'down') moveProfileEntry(index, 1);
    else if (act === 'remove') {
      state.profileDraft.entries.splice(index, 1);
      renderProfileEditor();
    }
  });

  $('prof-name').addEventListener('input', () => {
    if (state.profileDraft) state.profileDraft.name = $('prof-name').value;
  });

  $('prof-save').addEventListener('click', saveProfileDraft);
  $('prof-delete').addEventListener('click', deleteProfileDraft);
  $('prof-launch').addEventListener('click', () => {
    if (state.profileDraft && state.profileDraft.id) launchProfile(state.profileDraft.id);
    else toast(t('Сначала сохраните профиль'));
  });

  /* steam */
  $('steam-scan').addEventListener('click', async () => {
    const list = $('steam-list');
    list.innerHTML = `<div class="pick-empty">${esc(t('Ищу библиотеку Steam…'))}</div>`;
    const found = await api.steamScan();
    state.steam = found;

    list.innerHTML = found.length
      ? found.map(steamGame => `
          <label class="pick-row">
            <input type="checkbox" value="${esc(`${steamGame.name} [${steamGame.appid}]`)}">
            <span class="row-name">${esc(steamGame.name)}</span>
            <span class="row-meta">${esc(steamGame.appid)}</span>
          </label>`).join('')
      : `<div class="pick-empty">${esc(t('Steam не найден или библиотека пуста.'))}</div>`;
  });

  $('steam-list').addEventListener('change', event => {
    if (event.target.type !== 'checkbox') return;
    event.target.closest('.pick-row').classList.toggle('is-picked', event.target.checked);
  });

  $('steam-import').addEventListener('click', async () => {
    const names = [...$('steam-list').querySelectorAll('input:checked')].map(el => el.value);
    if (!names.length) { toast(t('Отметьте игры')); return; }
    const result = await api.importSteam(names);
    await refreshAfterEdit(result, t('Импортировано: {n}', { n: result.added }));
  });

  /* settings */
  document.querySelectorAll('[data-set-theme]').forEach(button => {
    button.addEventListener('click', () => {
      pulse(button);
      toggleTheme(button.dataset.setTheme);
    });
  });

  document.querySelectorAll('[data-set-lang]').forEach(button => {
    button.addEventListener('click', () => {
      pulse(button);
      setLanguage(button.dataset.setLang);
    });
  });

  $('scale-minus').addEventListener('click', () => setScale((state.settings.scale || 100) - 5));
  $('scale-plus').addEventListener('click', () => setScale((state.settings.scale || 100) + 5));
  $('scale-value').addEventListener('click', () => setScale(100));

  $('set-transitions').addEventListener('change', async () => {
    state.settings.transitions = $('set-transitions').checked;
    applySettings();
    const result = await api.setTransitions(state.settings.transitions);
    if (result && result.settings) state.settings = { ...state.settings, ...result.settings };
    applySettings();
  });

  $('set-tray').addEventListener('change', async () => {
    const wanted = $('set-tray').checked;
    const result = await api.setTray(wanted);
    if (result && result.settings) state.settings = { ...state.settings, ...result.settings };
    $('set-tray').checked = !!state.settings.tray;
    toast(state.settings.tray ? t('Значок в трее включён: закрытие окна сворачивает его в трей') : t('Значок в трее выключен'));
  });

  $('set-autostart').addEventListener('change', async () => {
    const wanted = $('set-autostart').checked;
    const result = await api.setAutostart(wanted);
    if (result && result.settings) state.settings = { ...state.settings, ...result.settings };
    $('set-autostart').checked = !!state.settings.autostart;
    toast(state.settings.autostart ? t('Автозапуск с Windows включён') : t('Автозапуск с Windows выключен'));
  });

  /* data export / import */
  $('btn-export').addEventListener('click', async () => {
    pulse($('btn-export'));
    const result = await api.exportData();
    if (!result || result.canceled) return;
    if (!result.ok) { toast(result.error ? t(result.error, result.errorVars) : t('Ошибка экспорта')); return; }
    toast(t('Экспортировано игр: {n}', { n: result.games }));
    if (state.view === 'journal') pushLog(`[OK] экспорт: ${result.file}`);
  });

  $('btn-import').addEventListener('click', async () => {
    pulse($('btn-import'));
    const ok = await confirmAction(
      t('ИМПОРТ ДАННЫХ?'),
      t('Игры, пути, профили и часы будут заменены содержимым файла.\nТекущий config.ini сохранится резервной копией в папке профиля.')
    );
    if (!ok) return;

    const result = await api.importData();
    if (!result || result.canceled) return;
    if (!result.ok) { toast(result.error ? t(result.error, result.errorVars) : t('Ошибка импорта')); return; }

    applyState(result);
    applySettings();
    relocalizeDynamic();
    refreshAll();
    loadEditGame(state.games[0] ? state.games[0].name : '');
    toast(t('Импортировано игр: {n}', { n: result.games.length }));
  });

  $('btn-wizard').addEventListener('click', () => { pulse($('btn-wizard')); openWizard(); });
  $('btn-reset-settings').addEventListener('click', () => { pulse($('btn-reset-settings')); resetSettingsToDefaults(); });
  $('btn-pin-taskbar').addEventListener('click', () => { pulse($('btn-pin-taskbar')); pinTaskbarNow(); });

  /* credits + update checker */
  $('btn-link-github').addEventListener('click', () => api.openExternal(state.project.github));
  $('btn-link-gitcode').addEventListener('click', () => api.openExternal(state.project.gitcode));
  $('btn-check-update').addEventListener('click', () => { pulse($('btn-check-update')); checkUpdates(true); });
  $('btn-update-download').addEventListener('click', () => { pulse($('btn-update-download')); downloadUpdate(); });
  $('btn-update-later').addEventListener('click', () => {
    state.update.dismissed = true;
    renderUpdateUI();
  });

  /* confirm */
  $('confirm-yes').addEventListener('click', () => settleConfirm(true));
  $('confirm-no').addEventListener('click', () => settleConfirm(false));

  /* running screen */
  $('run-cancel').addEventListener('click', () => $('running-screen').classList.add('hidden'));
  $('run-go').addEventListener('click', closeSelected);

  /* setup */
  $('setup-done').addEventListener('click', () => $('setup-screen').classList.add('hidden'));

  /* keyboard */
  document.addEventListener('keydown', event => {
    const key = event.key.toLowerCase();
    const code = event.code || '';
    const ctrl = event.ctrlKey || event.metaKey;
    const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName);

    if (state.wizard.active) {
      if (event.key === 'Escape' && state.wizard.step > 0) {
        event.preventDefault();
        wizardGo(state.wizard.step - 1);
      }
      return;
    }

    if (event.key === 'Escape') {
      if (confirmResolve) { settleConfirm(false); return; }
      if (!$('running-screen').classList.contains('hidden')) {
        $('running-screen').classList.add('hidden');
        return;
      }
      if (!$('setup-screen').classList.contains('hidden')) {
        $('setup-screen').classList.add('hidden');
        return;
      }
      if (state.view === 'manage' && !$('edit-item-form').classList.contains('hidden')) {
        closeItemForm();
        return;
      }
      if (state.view === 'library' && state.query) {
        clearSearch();
        if (document.activeElement === $('cat-search')) $('cat-search').blur();
        return;
      }
      if (state.view !== 'library') goView('library');
      return;
    }

    /* global hotkeys work even while typing; event.code keeps them layout-independent */
    if (ctrl && (code === 'KeyR' || key === 'r')) {
      event.preventDefault();
      launch();
      return;
    }
    if (ctrl && (code === 'KeyF' || key === 'f')) {
      event.preventDefault();
      goView('library');
      setTimeout(focusSearch, state.settings.transitions ? 130 : 0);
      return;
    }
    if (ctrl && (code === 'Comma' || event.key === ',')) {
      event.preventDefault();
      goView('settings');
      return;
    }

    if (typing) return;

    if ((event.key === '/' || code === 'Slash') && !ctrl && !event.altKey && state.view === 'library') {
      event.preventDefault();
      focusSearch();
      return;
    }

    if (state.view !== 'library') return;

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const visible = visibleEntries();
      if (!visible.length) return;
      const position = visible.findIndex(entry => entry.game.name === state.current);
      let next;
      if (position < 0) next = 0;
      else next = Math.min(visible.length - 1, Math.max(0, position + (event.key === 'ArrowDown' ? 1 : -1)));
      const name = visible[next].game.name;
      if (name !== state.current) selectGame(name);
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      launch();
    }
  });
}

boot().catch(err => {
  document.title = `ERROR: ${err.message}`;
  toast(t('Ошибка запуска: {message}', { message: err.message }));
});
