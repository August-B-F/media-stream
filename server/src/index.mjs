// media-server — HTTP entry point.
//
// Wires the layers together: metadata (browse/detail) is decoupled from sources (playback), and
// every playable resource is served through a signed, range-aware endpoint. The whole server is
// zero-dependency (Node built-ins only) so it runs with `node src/index.mjs` and nothing else.
//
//   metadata (TMDB, optional)  ─┐
//   sources.items()            ─┼─►  /api/catalog /api/search /api/meta   (browse + detail)
//                                │
//   sources.resolveStreams()   ─┴─►  /api/streams  ──►  signed /api/play  ──►  proxy (file|url)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { CFG, AUTH_WAS_GENERATED } from './config.mjs';
import { cors, send, readBody } from './lib/http.mjs';
import { signRef, verifyRef } from './lib/sign.mjs';
import * as tmdb from './metadata/tmdb.mjs';
import * as registry from './sources/registry.mjs';
import * as publicDomain from './sources/publicDomain.mjs';
import * as localLibrary from './sources/localLibrary.mjs';
import * as store from './store/store.mjs';
import { serveFile, serveUrl } from './stream/proxy.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIST = path.resolve(HERE, '../../web/dist');
const IMG_DIR = path.join(CFG.DATA_DIR, 'img-cache');

const HOUR = 3600e3, DAY = 24 * HOUR;
const PLAY_TTL = 12 * HOUR, IMG_TTL = 14 * DAY;
const sign = (obj, ttl) => signRef(CFG.AUTH_TOKEN, obj, Date.now() + ttl);
const verify = (p, t) => verifyRef(CFG.AUTH_TOKEN, p, t, Date.now());
const authed = (req) => req.headers.authorization === `Bearer ${CFG.AUTH_TOKEN}`;

// Give TMDB a signer so posters come back as signed /api/img URLs (no API key on the client).
tmdb.setImgSigner((p, size = 'w342') => {
  if (!p) return null;
  const { p: sp, t: st } = sign({ img: p, s: size }, IMG_TTL);
  return `/api/img?p=${sp}&t=${st}`;
});

// Turn a resolved stream into a signed, playable URL the client can hand straight to <video>.
function playUrl(stream) {
  const ref = stream.kind === 'file'
    ? { kind: 'file', file: stream.file, mime: stream.mime }
    : { kind: 'url', url: stream.url, mime: stream.mime };
  const { p, t } = sign(ref, PLAY_TTL);
  return `/api/play?p=${p}&t=${t}`;
}

store.load();
localLibrary.scan();

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  const qs = url.searchParams;
  try {
    if (req.method === 'OPTIONS') { res.writeHead(204, cors()); return res.end(); }
    if (p === '/api/health') return send(res, 200, { ok: true, tmdb: tmdb.tmdbEnabled(), sources: registry.sources().map((s) => s.name) });

    // ---- signed image proxy (no auth header; the URL itself is signed) ----
    if (p === '/api/img') {
      const ref = verify(qs.get('p'), qs.get('t'));
      if (!ref?.img) return send(res, 403, { error: 'bad signature' });
      const size = ref.s || 'w342';
      const cacheFile = path.join(IMG_DIR, crypto.createHash('sha1').update(size + ref.img).digest('hex'));
      try {
        const buf = fs.readFileSync(cacheFile);
        res.writeHead(200, cors({ 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=1209600, immutable' }));
        return res.end(buf);
      } catch {}
      try {
        const { bytes, type } = await tmdb.fetchImage(size, ref.img);
        try { fs.mkdirSync(IMG_DIR, { recursive: true }); fs.writeFileSync(cacheFile, bytes); } catch {}
        res.writeHead(200, cors({ 'content-type': type, 'cache-control': 'public, max-age=1209600, immutable' }));
        return res.end(bytes);
      } catch { return send(res, 502, { error: 'img upstream' }); }
    }

    // ---- signed playback (no auth header; a <video> can't send one) ----
    if (p === '/api/play') {
      const ref = verify(qs.get('p'), qs.get('t'));
      if (!ref) return send(res, 403, { error: 'bad signature' });
      if (ref.kind === 'file') return serveFile(req, res, ref);
      if (ref.kind === 'url') return serveUrl(req, res, ref);
      return send(res, 400, { error: 'bad ref' });
    }

    // ---- browse ----
    if (p === '/api/catalog') {
      const kind = qs.get('kind') || 'trending';
      const type = qs.get('type') || 'movie';
      let items = [];
      if (tmdb.tmdbEnabled()) {
        try { items = await tmdb.catalog({ kind, type, page: qs.get('page') || 1 }); } catch (e) { console.error('tmdb catalog', e.message); }
      }
      // Always surface the bundled/public-domain and local-library rows.
      const local = await registry.allItems({ kind, type });
      return send(res, 200, { items: [...local.filter((i) => i.type === type), ...items] });
    }
    if (p === '/api/search') {
      const q = (qs.get('q') || '').trim();
      if (!q) return send(res, 400, { error: 'q required' });
      const local = (await registry.allItems()).filter((i) => (i.title || '').toLowerCase().includes(q.toLowerCase()));
      let remote = [];
      if (tmdb.tmdbEnabled()) { try { remote = await tmdb.search(q); } catch (e) { console.error('tmdb search', e.message); } }
      return send(res, 200, { items: [...local, ...remote] });
    }
    if (p === '/api/meta') {
      const id = qs.get('id');
      if (!id) return send(res, 400, { error: 'id required' });
      const season = qs.get('season');
      try {
        if (id.startsWith('pd:')) return send(res, 200, await publicDomain.meta(id));
        if (id.startsWith('tmdb:')) return send(res, 200, await tmdb.meta(id, season));
        if (id.startsWith('local:')) {
          const item = (await localLibrary.items()).find((i) => i.id === id);
          if (item) return send(res, 200, { ...item, genres: [], cast: [], related: [] });
        }
        return send(res, 404, { error: 'no meta for id' });
      } catch (e) { return send(res, 502, { error: e.message }); }
    }

    // ---- streams for an item (the source layer) ----
    if (p === '/api/streams') {
      const item = {
        id: qs.get('id'), type: qs.get('type') || 'movie',
        title: qs.get('title') || '', year: qs.get('year') || null,
        season: qs.get('season'), episode: qs.get('episode'),
      };
      if (!item.id) return send(res, 400, { error: 'id required' });
      const streams = await registry.resolveStreams(item);
      return send(res, 200, {
        streams: streams.map((s) => ({
          id: s.id, label: s.label, quality: s.quality, source: s.source, mime: s.mime, size: s.size,
          url: playUrl(s),
        })),
      });
    }

    // ---- everything below mutates state → token-gated ----
    if (p.startsWith('/api/progress')) {
      if (req.method === 'GET') return send(res, 200, { progress: store.getProgress() });
      if (!authed(req)) return send(res, 401, { error: 'unauthorized' });
      if (req.method === 'PUT') return send(res, 200, store.putProgress(await readBody(req)));
      if (req.method === 'DELETE') return send(res, 200, store.deleteProgress(await readBody(req)));
    }
    if (p.startsWith('/api/library')) {
      if (req.method === 'GET') return send(res, 200, { items: store.getLibrary() });
      if (!authed(req)) return send(res, 401, { error: 'unauthorized' });
      if (req.method === 'POST') return send(res, 200, store.addToLibrary(await readBody(req)));
      if (req.method === 'DELETE') return send(res, 200, store.removeFromLibrary((await readBody(req)).id));
    }

    // ---- static: serve the built web client when present ----
    if (fs.existsSync(WEB_DIST)) return serveStatic(req, res, p);
    return send(res, 404, { error: 'not found' });
  } catch (e) {
    console.error('request failed', e);
    return send(res, 500, { error: 'internal' });
  }
});

const STATIC_MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.png': 'image/png' };
function serveStatic(req, res, p) {
  let rel = p === '/' ? '/index.html' : p;
  let file = path.join(WEB_DIST, path.normalize(rel));
  if (!file.startsWith(WEB_DIST)) { res.writeHead(403).end(); return; }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(WEB_DIST, 'index.html'); // SPA fallback
  try {
    const buf = fs.readFileSync(file);
    res.writeHead(200, { 'content-type': STATIC_MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(buf);
  } catch { res.writeHead(404).end('not found'); }
}

server.listen(CFG.PORT, () => {
  console.log(`media-server on http://localhost:${CFG.PORT}`);
  console.log(`  media dir : ${CFG.MEDIA_DIR}`);
  console.log(`  data dir  : ${CFG.DATA_DIR}`);
  console.log(`  tmdb      : ${tmdb.tmdbEnabled() ? 'enabled' : 'disabled (bundled catalog only)'}`);
  console.log(`  sources   : ${registry.sources().map((s) => s.name).join(', ')}`);
  if (AUTH_WAS_GENERATED) console.log(`  AUTH_TOKEN (generated): ${CFG.AUTH_TOKEN}`);
});
