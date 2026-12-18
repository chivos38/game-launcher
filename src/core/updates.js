'use strict';

/* Update checker: compares the running version with the latest published
   release on GitHub (falls back to the GitCode mirror). Read-only, no auto
   install — the user chooses to open the download page. */

const https = require('https');
const meta = require('./meta');

const AGENT = 'GameLauncher';
const TIMEOUT = 8000;

function requestJson(url) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const done = (err, value) => {
      if (settled) return;
      settled = true;
      if (err) reject(err); else resolve(value);
    };
    let req;
    try {
      req = https.get(url, {
        headers: {
          'User-Agent': `${AGENT}/${meta.version}`,
          'Accept': 'application/vnd.github+json, application/json',
          'Cache-Control': 'no-cache'
        }
      }, res => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          requestJson(res.headers.location).then(v => done(null, v), e => done(e));
          return;
        }
        let body = '';
        res.setEncoding('utf8');
        res.on('data', chunk => {
          body += chunk;
          if (body.length > 1024 * 1024) { req.destroy(); done(new Error('response too large')); }
        });
        res.on('end', () => {
          if (res.statusCode < 200 || res.statusCode >= 300) { done(new Error(`HTTP ${res.statusCode}`)); return; }
          try { done(null, JSON.parse(body)); } catch (e) { done(new Error('invalid JSON')); }
        });
      });
    } catch (err) {
      done(err);
      return;
    }
    req.setTimeout(TIMEOUT, () => { req.destroy(); done(new Error('timeout')); });
    req.on('error', err => done(err));
  });
}

function cleanVersion(value) {
  return String(value == null ? '' : value).trim().replace(/^v/i, '').replace(/[^0-9.].*$/, '');
}

function parseVersion(value) {
  const clean = cleanVersion(value);
  if (!clean) return [];
  return clean.split('.').map(part => parseInt(part, 10) || 0);
}

function compareVersions(a, b) {
  const left = parseVersion(a);
  const right = parseVersion(b);
  const len = Math.max(left.length, right.length);
  for (let i = 0; i < len; i++) {
    const x = left[i] || 0;
    const y = right[i] || 0;
    if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
}

function pickAsset(assets) {
  const list = (Array.isArray(assets) ? assets : []).filter(asset => asset && (asset.browser_download_url || asset.download_url));
  const urlOf = asset => asset.browser_download_url || asset.download_url;
  const zip = list.find(asset => /\.zip$/i.test(asset.name || '')) || list.find(asset => /portable/i.test(asset.name || '') && /\.exe$/i.test(asset.name || ''));
  const exe = list.find(asset => /\.exe$/i.test(asset.name || ''));
  const chosen = zip || exe || null;
  return chosen ? { name: chosen.name || '', url: urlOf(chosen), size: Number(chosen.size) || 0 } : null;
}

function normalizeRelease(raw, fallbackUrl) {
  if (!raw || typeof raw !== 'object') return null;
  const version = cleanVersion(raw.tag_name || raw.tag || raw.version);
  if (!version) return null;
  const assets = Array.isArray(raw.assets) ? raw.assets.map(asset => ({
    name: asset.name || asset.file_name || '',
    size: asset.size || 0,
    browser_download_url: asset.browser_download_url || asset.download_url || asset.url || ''
  })) : [];
  return {
    version,
    tag: raw.tag_name || `v${version}`,
    title: raw.name || `Game Launcher ${version}`,
    notes: raw.body || '',
    publishedAt: raw.published_at || raw.created_at || '',
    pageUrl: raw.html_url || fallbackUrl,
    downloadUrl: pickAsset(assets) ? pickAsset(assets).url : (raw.html_url || fallbackUrl),
    assetName: pickAsset(assets) ? pickAsset(assets).name : '',
    assetSize: pickAsset(assets) ? pickAsset(assets).size : 0,
    prerelease: !!raw.prerelease,
    source: 'github'
  };
}

async function fromGithub() {
  const data = await requestJson(`https://api.github.com/repos/chivos38/game-launcher/releases/latest`);
  const info = normalizeRelease(data, meta.githubReleases);
  if (!info) throw new Error('no release');
  return info;
}

async function fromGitcode() {
  const data = await requestJson(`https://gitcode.com/api/v5/repos/Chivos123/game-launcher/releases?per_page=5`);
  const list = Array.isArray(data) ? data : (Array.isArray(data && data.releases) ? data.releases : (Array.isArray(data && data.data) ? data.data : []));
  const items = list
    .map(item => normalizeRelease(item, meta.gitcodeReleases))
    .filter(Boolean)
    .sort((a, b) => compareVersions(b.version, a.version));
  if (!items.length) throw new Error('no release');
  const info = items[0];
  info.source = 'gitcode';
  return info;
}

async function checkForUpdates(currentVersion) {
  const current = cleanVersion(currentVersion || meta.version);
  let release = null;
  let sourceError = '';
  try {
    release = await fromGithub();
  } catch (first) {
    sourceError = String((first && first.message) || first);
    try {
      release = await fromGitcode();
    } catch (second) {
      return { ok: false, error: 'network', detail: sourceError || String((second && second.message) || second), current };
    }
  }
  const available = compareVersions(release.version, current) > 0;
  return {
    ok: true,
    current,
    latest: release.version,
    update: available,
    release: available ? release : null,
    checkedAt: Date.now()
  };
}

module.exports = { checkForUpdates, compareVersions, cleanVersion, parseVersion };
