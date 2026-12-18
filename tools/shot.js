'use strict';

/* Dev-only: renders the launcher at 1440x880 and saves screenshots.
   Run: env -u ELECTRON_RUN_AS_NODE ./node_modules/electron/dist/electron.exe tools/shot.js */

const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');

app.disableHardwareAcceleration();
app.commandLine.appendSwitch('force-device-scale-factor', '1');

const root = path.join(__dirname, '..');
const renderer = path.join(root, 'src', 'renderer', 'index.html');
const outDir = path.join(root, '..', '.preview');
const W = Number(process.env.GL_W) || 1440;
const H = Number(process.env.GL_H) || 880;
const TAG = W === 1440 ? '' : `-${W}`;

const SHOTS = [
  { name: 'shot-library-dark', action: null },
  { name: 'shot-crop-bottom', rect: { x: 0, y: 800, width: 1440, height: 80 } },
  { name: 'shot-crop-hero', rect: { x: 300, y: 40, width: 780, height: 460 } },
  { name: 'shot-detail-catalog', rect: { x: 0, y: 52, width: 300, height: 540 } },
  { name: 'shot-detail-hero', rect: { x: 1300, y: 52, width: 140, height: 430 } },
  { name: 'shot-items-active', action: `document.querySelectorAll('.item-row')[2].click()` },
  { name: 'shot-library-light', action: `document.getElementById('btn-theme').click()` },
  { name: 'shot-library-dark2', action: `document.getElementById('btn-theme').click()` },
  { name: 'shot-journal', action: `document.querySelector('.nav-tab[data-view="journal"]').click()` },
  { name: 'shot-journal-lines', action: `['[ERR] Трейнер: файл не найден по указанному пути','=== CS2 — старт ===','[OK] Counter-Strike 2','[!] Genshin Impact: нужны права администратора — подтвердите запрос UAC','[OK] Genshin Impact — от администратора','[ERR] Genshin Impact: запуск от администратора не выполнен (запрос прав отклонён)'].forEach(l=>{const r=document.createElement('div');r.dataset.raw=l;r.dataset.text=l;r.className='log-line '+(l.startsWith('[ERR]')?'err has-copy':l.startsWith('[OK]')?'ok':'head');const t=document.createElement('span');t.className='log-time';t.textContent='21:14:02';const b=document.createElement('span');b.className='log-text';b.textContent=l;r.append(t,b);if(l.startsWith('[ERR]')){const c=document.createElement('button');c.className='log-copy';b.append(c);}document.getElementById('log-list').append(r);});document.getElementById('log-empty').classList.add('hidden');` },
  { name: 'shot-manage', action: `document.querySelector('.nav-tab[data-view="manage"]').click()` },
  { name: 'shot-manage-item', action: `document.querySelector('.seg[data-panel="p-item"]').click()` },
  { name: 'shot-manage-edit', action: `document.querySelector('.seg[data-panel="p-edit"]').click()` },
  { name: 'shot-manage-edit-item', action: `document.querySelectorAll('.edit-item-row')[1].click()` },
  { name: 'shot-manage-steam', action: `document.querySelector('.seg[data-panel="p-steam"]').click()` },
  { name: 'shot-settings', action: `document.querySelector('.nav-tab[data-view="settings"]').click()` },
  { name: 'shot-running', action: `document.querySelector('.nav-tab[data-view="library"]').click(); setTimeout(()=>document.getElementById('btn-stop').click(),300)` },
  { name: 'shot-flash', action: `document.getElementById('run-cancel').click(); document.querySelector('.nav-tab[data-view="settings"]').click()`, wait: 70 },
  { name: 'shot-flash-crop', rect: { x: 0, y: 0, width: 1440, height: 130 } },
  { name: 'shot-lib-again', action: `document.querySelector('.nav-tab[data-view="library"]').click()` },

  /* 3.3: search / filters / sort */
  { name: 'shot-search', action: `(()=>{const i=document.getElementById('cat-search');i.value='e';i.dispatchEvent(new Event('input',{bubbles:true}));})()` },
  { name: 'shot-search-empty', action: `(()=>{const i=document.getElementById('cat-search');i.value='zzzz';i.dispatchEvent(new Event('input',{bubbles:true}));})()` },
  { name: 'shot-filter-steam', action: `document.getElementById('cat-search-clear').click();document.querySelector('[data-filter="steam"]').click()` },
  { name: 'shot-filter-own', action: `document.querySelector('[data-filter="own"]').click()` },
  { name: 'shot-hidden-on', action: `document.querySelector('[data-filter="all"]').click();document.getElementById('cat-hidden').click()` },
  { name: 'shot-sort-name', action: `document.getElementById('cat-hidden').click();(()=>{const s=document.getElementById('cat-sort');s.value='name';s.dispatchEvent(new Event('change',{bubbles:true}));})()` },
  { name: 'shot-sort-time', action: `(()=>{const s=document.getElementById('cat-sort');s.value='time';s.dispatchEvent(new Event('change',{bubbles:true}));})()` },
  { name: 'shot-sort-added', action: `(()=>{const s=document.getElementById('cat-sort');s.value='added';s.dispatchEvent(new Event('change',{bubbles:true}));})()` },
  { name: 'shot-sort-reset', action: `(()=>{const s=document.getElementById('cat-sort');s.value='order';s.dispatchEvent(new Event('change',{bubbles:true}));})()` },

  /* 3.4: hide / unhide from the library */
  { name: 'shot-hide-select', action: `document.querySelector('.game-row[data-game="Counter-Strike 2"]').click()` },
  { name: 'shot-hide-after', action: `document.getElementById('btn-hide-current').click()`, wait: 900 },
  { name: 'shot-hidden-filter', action: `document.getElementById('cat-hidden').click()`, wait: 500 },
  { name: 'shot-hidden-select', action: `(()=>{const row=[...document.querySelectorAll('.game-row')].find(r=>r.dataset.game==='Counter-Strike 2'); if(row) row.click();})()`, wait: 500 },
  { name: 'shot-unhidden', action: `document.getElementById('btn-hide-current').click()`, wait: 900 },
  { name: 'shot-hidden-off', action: `document.getElementById('cat-hidden').click()`, wait: 500 },

  /* 3.3: profiles */
  { name: 'shot-profiles', action: `document.querySelector('.nav-tab[data-view="profiles"]').click()` },
  { name: 'shot-profiles-open', action: `document.querySelectorAll('.prof-row')[1].click()` },
  { name: 'shot-profile-new', action: `document.getElementById('btn-prof-new').click()` },

  /* 3.3: chain drag + alignment */
  { name: 'shot-chain', action: `document.querySelector('.nav-tab[data-view="manage"]').click();document.querySelector('.seg[data-panel="p-item"]').click()` },
  { name: 'shot-chain-drop', action: `(()=>{const flow=document.getElementById('chain-flow');const nodes=flow.querySelectorAll('.chain-node');const a=nodes[0],b=nodes[2];const dt=new DataTransfer();a.dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:dt}));const r=b.getBoundingClientRect();flow.dispatchEvent(new DragEvent('dragover',{bubbles:true,dataTransfer:dt,clientX:r.left+r.width-4,clientY:r.top+r.height/2}));})()`, wait: 300 },
  { name: 'shot-chain-moved', action: `(()=>{const flow=document.getElementById('chain-flow');const dt=new DataTransfer();flow.dispatchEvent(new DragEvent('drop',{bubbles:true,dataTransfer:dt,clientX:flow.getBoundingClientRect().left+400,clientY:flow.getBoundingClientRect().top+30}));})()` },
  { name: 'shot-edit-item-align', action: `document.querySelector('.seg[data-panel="p-edit"]').click();setTimeout(()=>document.querySelectorAll('.edit-item-row')[1].click(),100)` },
  { name: 'shot-edit-game-align', action: `document.querySelector('.seg[data-panel="p-edit"]').click()` },

  /* 3.3: languages */
  { name: 'shot-en-setup', action: `document.querySelector('.nav-tab[data-view="settings"]').click();setTimeout(()=>document.querySelector('[data-set-lang="en"]').click(),150)`, wait: 1100 },
  { name: 'shot-en-library', action: `document.querySelector('.nav-tab[data-view="library"]').click()` },
  { name: 'shot-en-journal', action: `document.querySelector('.nav-tab[data-view="journal"]').click()` },
  { name: 'shot-en-profiles', action: `document.querySelector('.nav-tab[data-view="profiles"]').click();setTimeout(()=>document.querySelectorAll('.prof-row')[0].click(),100)` },
  { name: 'shot-en-manage-item', action: `document.querySelector('.nav-tab[data-view="manage"]').click();document.querySelector('.seg[data-panel="p-item"]').click()` },
  { name: 'shot-en-manage-edit', action: `document.querySelector('.seg[data-panel="p-edit"]').click()` },
  { name: 'shot-zh-setup', action: `document.querySelector('.nav-tab[data-view="settings"]').click();setTimeout(()=>document.querySelector('[data-set-lang="zh"]').click(),150)`, wait: 1100 },
  { name: 'shot-zh-library', action: `document.querySelector('.nav-tab[data-view="library"]').click()` },
  { name: 'shot-zh-journal', action: `document.querySelector('.nav-tab[data-view="journal"]').click()` },
  { name: 'shot-zh-profiles', action: `document.querySelector('.nav-tab[data-view="profiles"]').click();setTimeout(()=>document.querySelectorAll('.prof-row')[0].click(),100)` },
  { name: 'shot-zh-manage-item', action: `document.querySelector('.nav-tab[data-view="manage"]').click();document.querySelector('.seg[data-panel="p-item"]').click()` },
  { name: 'shot-zh-settings', action: `document.querySelector('.nav-tab[data-view="settings"]').click()` },

  /* 3.3: scale + back to RU */
  { name: 'shot-scale-120', action: `setTimeout(()=>{for(let i=0;i<4;i++)document.getElementById('scale-plus').click();},150)`, wait: 900 },
  { name: 'shot-back-ru', action: `document.querySelector('[data-set-lang="ru"]').click();setTimeout(()=>{document.getElementById('scale-value').click();document.querySelector('.nav-tab[data-view="library"]').click();},150)`, wait: 900 },
  { name: 'shot-tray-on', action: `document.querySelector('.nav-tab[data-view="settings"]').click();setTimeout(()=>{document.getElementById('set-tray').click();document.getElementById('set-autostart').click();},150)`, wait: 700 },
  { name: 'shot-final-library', action: `setTimeout(()=>document.querySelector('.nav-tab[data-view="library"]').click(),150)`, wait: 800 },

  /* 3.4: onboarding wizard (4 steps, RU / EN / ZH) */
  { name: 'shot-wizard-lang', action: `openWizard()` },
  { name: 'shot-wizard-lang-en', action: `document.querySelector('[data-wz-lang="en"]').click()`, wait: 1200 },
  { name: 'shot-wizard-games-en', action: `document.getElementById('wz-next').click()`, wait: 700 },
  { name: 'shot-wizard-steam-en', action: `document.getElementById('wz-steam').click()`, wait: 600 },
  { name: 'shot-wizard-own-en', action: `document.getElementById('wz-own').click()`, wait: 600 },
  { name: 'shot-wizard-apps-en', action: `document.getElementById('wz-next').click()`, wait: 1500 },
  { name: 'shot-wizard-browse-en', action: `document.querySelector('.wz-app[data-app="line"] [data-act="browse"]').click()`, wait: 600 },
  { name: 'shot-wizard-finish-en', action: `document.getElementById('wz-next').click()`, wait: 500 },
  { name: 'shot-wizard-lang-zh', action: `wizardGo(0);setTimeout(()=>document.querySelector('[data-wz-lang="zh"]').click(),120)`, wait: 1400 },
  { name: 'shot-wizard-apps-zh', action: `wizardGo(2)`, wait: 700 },
  { name: 'shot-wizard-finish-zh', action: `wizardGo(3)`, wait: 700 },
  { name: 'shot-wizard-lang-ru', action: `wizardGo(0);setTimeout(()=>document.querySelector('[data-wz-lang="ru"]').click(),120)`, wait: 1400 },
  { name: 'shot-wizard-apps-ru', action: `wizardGo(2)`, wait: 700 },
  { name: 'shot-wizard-finish-ru', action: `wizardGo(3)`, wait: 700 },
  { name: 'shot-wizard-done', action: `document.getElementById('wz-finish').click()`, wait: 1400 },
  { name: 'shot-settings-reset', action: `document.querySelector('.nav-tab[data-view="settings"]').click()`, wait: 700 },

  /* 3.5: credits, update banner, language variants */
  { name: 'shot-update-check', action: `document.getElementById('btn-check-update').click()`, wait: 900 },
  { name: 'shot-update-banner', action: `document.querySelector('.nav-tab[data-view="library"]').click()`, wait: 4500 },
  { name: 'shot-update-en', action: `document.querySelector('[data-set-lang="en"]').click(); setTimeout(()=>document.querySelector('.nav-tab[data-view="settings"]').click(), 200)`, wait: 1300 },
  { name: 'shot-update-zh', action: `document.querySelector('[data-set-lang="zh"]').click()`, wait: 1000 },
  { name: 'shot-update-back-ru', action: `document.querySelector('[data-set-lang="ru"]').click(); setTimeout(()=>document.querySelector('.nav-tab[data-view="library"]').click(), 200)`, wait: 1200 }
];

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

/* Layout invariants checked on every screenshot. Returns a list of problems. */
const CHECK_JS = `(() => {
  const issues = [];
  const de = document.documentElement;
  if (de.scrollWidth > window.innerWidth + 1) issues.push('page h-overflow ' + de.scrollWidth + ' > ' + window.innerWidth);
  if (de.scrollHeight > window.innerHeight + 1) issues.push('page v-overflow ' + de.scrollHeight + ' > ' + window.innerHeight);
  const bar = document.querySelector('.topbar');
  const barR = bar.getBoundingClientRect();
  if (bar.scrollWidth > bar.clientWidth + 1) issues.push('topbar overflow ' + bar.scrollWidth + ' > ' + bar.clientWidth);
  document.querySelectorAll('.nav-tab').forEach(tab => {
    if (tab.scrollWidth > tab.clientWidth + 1) issues.push('nav-tab clipped: ' + tab.textContent.trim());
    const r = tab.getBoundingClientRect();
    if (r.bottom > barR.bottom + 0.5) issues.push('nav-tab taller than bar: ' + tab.textContent.trim());
  });
  const grip = document.querySelector('.drag-grip');
  const gr = grip.getBoundingClientRect();
  const nav = document.querySelector('.nav');
  const navR = nav.getBoundingClientRect();
  if (gr.width < 60) issues.push('drag-grip too narrow: ' + Math.round(gr.width));
  if (gr.left < navR.right - 0.5) issues.push('drag-grip overlaps nav');
  const hit = document.elementFromPoint(gr.left + gr.width / 2, gr.top + gr.height / 2);
  if (!hit || hit.closest('button,a,input,select,.nav')) issues.push('drag-grip center is not free topbar space: ' + (hit ? hit.className : 'null'));
  const views = document.querySelectorAll('.view.is-active');
  if (views.length !== 1) issues.push('active views: ' + views.length);
  // Flash blade must sit directly under the top bar.
  const flash = document.querySelector('.flash');
  if (flash) {
    const after = getComputedStyle(flash, '::after');
    const top = parseFloat(after.top);
    if (Number.isFinite(top) && Math.abs(top - barR.height) > 1.5) issues.push('flash blade top ' + after.top + ' vs bar ' + barR.height);
  }
  // Form alignment: label line height + distance from label to control must be uniform.
  const fields = [...document.querySelectorAll('.view.is-active .field')].filter(f => {
    const r = f.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.bottom > barR.bottom && r.top < window.innerHeight;
  });
  const heights = new Set();
  const gaps = new Set();
  fields.forEach(f => {
    const span = f.querySelector(':scope > span:not(.input-row)');
    if (!span) return;
    const sr = span.getBoundingClientRect();
    const label = span.textContent.trim().slice(0, 22);
    const ctrls = [...f.querySelectorAll('input,select,textarea')].filter(c => {
      const r = c.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
    const fr = f.getBoundingClientRect();
    const row = f.querySelector(':scope > .input-row');
    if (row) {
      const rr = row.getBoundingClientRect();
      if (rr.height < 40) issues.push('input-row collapsed h=' + Math.round(rr.height) + ': ' + label);
      if (getComputedStyle(row).display !== 'grid') issues.push('input-row display=' + getComputedStyle(row).display + ': ' + label);
    }
    if (!ctrls.length) return;
    heights.add(Math.round(sr.height * 10) / 10);
    gaps.add(Math.round((ctrls[0].getBoundingClientRect().top - sr.bottom) * 10) / 10);
    ctrls.forEach(c => {
      const r = c.getBoundingClientRect();
      if (r.top < sr.bottom - 0.5 && r.bottom > sr.top + 0.5) issues.push('control overlaps its label: ' + label);
      if (r.bottom > fr.bottom + 0.5) issues.push('control overflows its field: ' + label);
    });
  });
  const fRects = fields.map(f => ({
    r: f.getBoundingClientRect(),
    name: (f.querySelector(':scope > span:not(.input-row)') || {}).textContent || ''
  }));
  for (let i = 0; i < fRects.length; i++) for (let j = i + 1; j < fRects.length; j++) {
    const a = fRects[i].r, b = fRects[j].r;
    if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) {
      issues.push('fields overlap: ' + fRects[i].name.trim().slice(0, 14) + ' <> ' + fRects[j].name.trim().slice(0, 14));
    }
  }
  if (heights.size > 1) issues.push('field label heights differ: ' + [...heights].join(', '));
  if (gaps.size > 1) issues.push('field label-to-control gaps differ: ' + [...gaps].join(', '));
  const wiz = document.getElementById('wizard');
  if (wiz && !wiz.classList.contains('hidden')) {
    if (wiz.querySelectorAll('.wz-step').length !== 4) issues.push('wizard steps: ' + wiz.querySelectorAll('.wz-step').length);
    if (wiz.querySelectorAll('.wz-step.is-active').length !== 1) issues.push('wizard active step count');
    const content = document.getElementById('wz-content');
    if (content.scrollWidth > content.clientWidth + 1) issues.push('wizard content h-overflow');
    const foot = wiz.querySelector('.wz-foot');
    if (foot && foot.getBoundingClientRect().bottom > window.innerHeight + 1) issues.push('wizard footer below viewport');
    wiz.querySelectorAll('.wz-btn:not(.hidden), .wz-card-btn, .wz-app-browse').forEach(b => {
      const r = b.getBoundingClientRect();
      if (r.width > 0 && (b.scrollWidth > b.clientWidth + 1 || r.right > window.innerWidth + 0.5)) issues.push('wizard button clipped: ' + b.textContent.trim());
    });
  }
  return issues;
})()`;

const METRICS_JS = `(() => {
  const screen = document.getElementById('running-screen');
  const rect = screen && !screen.classList.contains('hidden') ? screen.getBoundingClientRect() : null;
  const bar = document.querySelector('.topbar').getBoundingClientRect();
  return { vw: window.innerWidth, vh: window.innerHeight, bar: Math.round(bar.height), screen: rect ? [Math.round(rect.width), Math.round(rect.height)] : null };
})()`;

const FIELD_JS = `(() => {
  const rows = [];
  document.querySelectorAll('.view.is-active .field').forEach(f => {
    const span = f.querySelector(':scope > span:not(.input-row)');
    const ctrl = f.querySelector('input,select,textarea');
    if (!span || !ctrl) return;
    const sr = span.getBoundingClientRect();
    const cr = ctrl.getBoundingClientRect();
    if (sr.width === 0) return;
    rows.push({ h: Math.round(sr.height * 10) / 10, gap: Math.round((cr.top - sr.bottom) * 10) / 10, label: span.textContent.trim().slice(0, 28) });
  });
  return rows;
})()`;

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: W,
    height: H,
    x: 0,
    y: 0,
    useContentSize: true,
    frame: false,
    show: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    backgroundColor: '#0E0F11',
    webPreferences: {
      preload: path.join(__dirname, 'shot-preload.js'),
      contextIsolation: false,
      nodeIntegration: false,
      sandbox: false
    }
  });

  win.setAlwaysOnTop(true, 'screen-saver');
  win.focus();
  const errors = [];
  const issues = new Set();
  win.webContents.on('console-message', (_e, _l, message) => {
    if (/error|uncaught|failed/i.test(message)) errors.push(message);
  });

  await win.loadFile(renderer);
  win.webContents.setZoomFactor(1);
  {
    const inner = await win.webContents.executeJavaScript('[window.innerWidth, window.innerHeight]');
    const bounds = win.getContentBounds();
    const k = inner[0] / bounds.width;
    if (Math.abs(k - 1) > 0.01) {
      win.setContentSize(Math.round(W / k), Math.round(H / k));
      await wait(600);
    }
  }
  await wait(900);

  fs.mkdirSync(outDir, { recursive: true });

  for (const shot of SHOTS) {
    if (shot.action) {
      try { await win.webContents.executeJavaScript(shot.action, true); } catch (err) { errors.push(err.message); }
      await wait(shot.wait || 1100);
    }
    try {
      const info = await win.webContents.executeJavaScript(METRICS_JS, true);
      if (info.screen) console.log(`VIEW ${shot.name} ${info.vw}x${info.vh} bar=${info.bar} screen=${info.screen.join('x')}`);
      const found = await win.webContents.executeJavaScript(CHECK_JS, true);
      (found || []).forEach(item => issues.add(`${shot.name}: ${item}`));
      if (/align|manage-item|manage-edit|chain/.test(shot.name)) {
        const rows = await win.webContents.executeJavaScript(FIELD_JS, true);
        const hs = [...new Set(rows.map(r => r.h))];
        const gs = [...new Set(rows.map(r => r.gap))];
        console.log(`FIELDS ${shot.name}: n=${rows.length} heights=[${hs.join(',')}] gaps=[${gs.join(',')}]`);
      }
    } catch (err) {
      errors.push(err.message);
    }
    const image = await win.webContents.capturePage(shot.rect);
    const file = path.join(outDir, `${shot.name}${TAG}.png`);
    fs.writeFileSync(file, image.toPNG());
    console.log(`SAVED ${file}`);
  }

  if (issues.size) console.log('LAYOUT_ISSUES:\n' + [...issues].join('\n'));
  else console.log('NO_LAYOUT_ISSUES');

  if (errors.length) console.log('CONSOLE_ERRORS:\n' + errors.join('\n'));
  else console.log('NO_CONSOLE_ERRORS');

  app.quit();
});
