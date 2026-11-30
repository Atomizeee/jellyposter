'use strict';
/**
 * Jellyposter - a live "now playing / recently added" poster display for Jellyfin.
 * Zero runtime dependencies: only Node.js built-ins (Node 18+).
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { Readable } = require('node:stream');

const num = (v, d, min = 1) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) && n >= min ? n : d;
};

const cfg = {
  url: (process.env.JELLYFIN_URL || '').replace(/\/+$/, ''),
  key: process.env.JELLYFIN_API_KEY || '',
  port: num(process.env.PORT, 3000),
  title: process.env.DISPLAY_TITLE || '',
  slideSeconds: num(process.env.SLIDE_SECONDS, 12, 3),
  pollSeconds: num(process.env.POLL_SECONDS, 5, 2),
  recentCount: num(process.env.RECENT_COUNT, 20),
  cacheSeconds: num(process.env.CACHE_SECONDS, 60, 5),
  includeTypes: (process.env.RECENT_TYPES || 'Movie,Series').split(',').map((s) => s.trim()).filter(Boolean),
  hideUsers: /^(1|true|yes)$/i.test(process.env.HIDE_USERNAMES || ''),
  showNowPlaying: !/^(0|false|no)$/i.test(process.env.SHOW_NOW_PLAYING || 'true'),
  showRecent: !/^(0|false|no)$/i.test(process.env.SHOW_RECENTLY_ADDED || 'true'),
};

if (!cfg.url || !cfg.key) {
  console.error('JELLYFIN_URL and JELLYFIN_API_KEY must be set. See README.md.');
  process.exit(1);
}

// ---------- Jellyfin helpers ----------

async function jf(pathAndQuery, { raw = false } = {}) {
  const res = await fetch(cfg.url + pathAndQuery, {
    headers: {
      'X-Emby-Token': cfg.key,
      Authorization: `MediaBrowser Token="${cfg.key}"`,
      Accept: raw ? '*/*' : 'application/json',
    },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Jellyfin ${res.status} for ${pathAndQuery.split('?')[0]}`);
  return raw ? res : res.json();
}

const imgUrl = (id, type, tag) =>
  `/img/${id}/${type}${tag ? `?tag=${encodeURIComponent(tag)}` : ''}`;

function posterOf(item) {
  if (item.Type === 'Episode' && item.SeriesId && item.SeriesPrimaryImageTag)
    return imgUrl(item.SeriesId, 'Primary', item.SeriesPrimaryImageTag);
  if (item.ImageTags && item.ImageTags.Primary) return imgUrl(item.Id, 'Primary', item.ImageTags.Primary);
  if (item.SeriesId && item.SeriesPrimaryImageTag) return imgUrl(item.SeriesId, 'Primary', item.SeriesPrimaryImageTag);
  if (item.AlbumId && item.AlbumPrimaryImageTag) return imgUrl(item.AlbumId, 'Primary', item.AlbumPrimaryImageTag);
  return null;
}

function backdropOf(item) {
  if (item.BackdropImageTags && item.BackdropImageTags[0]) return imgUrl(item.Id, 'Backdrop', item.BackdropImageTags[0]);
  if (item.ParentBackdropItemId && item.ParentBackdropImageTags && item.ParentBackdropImageTags[0])
    return imgUrl(item.ParentBackdropItemId, 'Backdrop', item.ParentBackdropImageTags[0]);
  return null;
}

const pad = (n) => String(n).padStart(2, '0');

function describe(item) {
  let title = item.Name || 'Unknown';
  let subtitle = '';
  if (item.Type === 'Episode') {
    title = item.SeriesName || title;
    const code = item.ParentIndexNumber != null && item.IndexNumber != null
      ? `S${pad(item.ParentIndexNumber)}E${pad(item.IndexNumber)} · ` : '';
    subtitle = code + (item.Name || '');
  } else if (item.Type === 'Audio') {
    subtitle = [(item.Artists || [])[0] || item.AlbumArtist, item.Album].filter(Boolean).join(' · ');
  }
  const meta = [
    item.ProductionYear,
    item.OfficialRating,
    item.CommunityRating ? `★ ${Number(item.CommunityRating).toFixed(1)}` : null,
  ].filter(Boolean);
  return {
    id: item.Id,
    type: item.Type,
    title,
    subtitle,
    meta,
    genres: (item.Genres || []).slice(0, 3),
    overview: item.Overview || '',
    poster: posterOf(item),
    backdrop: backdropOf(item),
  };
}

// ---------- data fetchers ----------

async function getNowPlaying() {
  if (!cfg.showNowPlaying) return [];
  const sessions = await jf('/Sessions?activeWithinSeconds=60');
  const seen = new Set();
  const out = [];
  for (const s of sessions) {
    const item = s.NowPlayingItem;
    if (!item) continue;
    const base = describe(item);
    const ticks = item.RunTimeTicks || 0;
    out.push({
      ...base,
      key: `${s.Id}:${item.Id}`,
      user: cfg.hideUsers ? null : s.UserName || null,
      paused: !!(s.PlayState && s.PlayState.IsPaused),
      progress: ticks ? Math.min(1, Math.max(0, ((s.PlayState && s.PlayState.PositionTicks) || 0) / ticks)) : null,
    });
    seen.add(item.Id);
  }
  return out;
}

let recentCache = { at: 0, items: [] };
async function getRecent() {
  if (!cfg.showRecent) return [];
  if (Date.now() - recentCache.at < cfg.cacheSeconds * 1000) return recentCache.items;
  const q = new URLSearchParams({
    Recursive: 'true',
    SortBy: 'DateCreated',
    SortOrder: 'Descending',
    IncludeItemTypes: cfg.includeTypes.join(','),
    Limit: String(cfg.recentCount),
    Fields: 'Overview,Genres,ProductionYear,CommunityRating,OfficialRating,DateCreated',
    ImageTypeLimit: '1',
    EnableImageTypes: 'Primary,Backdrop',
  });
  const data = await jf(`/Items?${q}`);
  const items = (data.Items || []).map(describe).filter((i) => i.poster).map((i) => ({ ...i, key: i.id }));
  recentCache = { at: Date.now(), items };
  return items;
}

// ---------- HTTP server ----------

const PUBLIC = path.join(__dirname, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function sendJson(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function handleImage(req, res, id, type, query) {
  if (!/^[0-9a-f-]{32,36}$/i.test(id) || !['Primary', 'Backdrop'].includes(type)) {
    res.writeHead(400).end('bad request');
    return;
  }
  const q = new URLSearchParams({ quality: '90', maxHeight: type === 'Backdrop' ? '1080' : '1200' });
  const tag = query.get('tag');
  if (tag && /^[\w-]{1,64}$/.test(tag)) q.set('tag', tag);
  try {
    const upstream = await jf(`/Items/${id}/Images/${type}?${q}`, { raw: true });
    res.writeHead(200, {
      'Content-Type': upstream.headers.get('content-type') || 'image/jpeg',
      'Cache-Control': 'public, max-age=86400',
    });
    Readable.fromWeb(upstream.body).pipe(res);
  } catch (err) {
    res.writeHead(404).end('not found');
  }
}

function serveStatic(req, res, pathname) {
  const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC + path.sep)) {
    res.writeHead(403).end('forbidden');
    return;
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404).end('not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://localhost');
  try {
    if (u.pathname === '/healthz') return sendJson(res, 200, { ok: true });

    if (u.pathname === '/api/state') {
      const [nowPlaying, recent] = await Promise.all([getNowPlaying(), getRecent()]);
      return sendJson(res, 200, {
        nowPlaying,
        recent,
        config: { title: cfg.title, slideSeconds: cfg.slideSeconds, pollSeconds: cfg.pollSeconds },
      });
    }

    const m = u.pathname.match(/^\/img\/([^/]+)\/(\w+)$/);
    if (m) return handleImage(req, res, m[1], m[2], u.searchParams);

    return serveStatic(req, res, u.pathname);
  } catch (err) {
    console.error(new Date().toISOString(), err.message);
    return sendJson(res, 502, { error: 'Could not reach Jellyfin', detail: err.message });
  }
});

server.listen(cfg.port, () => {
  console.log(`Jellyposter listening on :${cfg.port}, Jellyfin at ${cfg.url}`);
  jf('/System/Info/Public')
    .then((i) => console.log(`Connected to Jellyfin "${i.ServerName}" v${i.Version}`))
    .catch((e) => console.error(`Warning: cannot reach Jellyfin yet (${e.message})`));
});

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => server.close(() => process.exit(0)));
