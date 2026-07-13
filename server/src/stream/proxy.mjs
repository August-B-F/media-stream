// Playback serving. Two paths, one range contract:
//
//   serveFile  — range-read a local file off disk (kind: 'file').
//   serveUrl   — range-proxy a remote http(s) URL (kind: 'url'), relaying the upstream's own
//                range/length/type headers so seeking works against the origin.
//
// Both honour HTTP Range so a <video> element can seek without downloading the whole file, and
// both survive the player's constant open/close/abort churn (seeking): the AbortError raised on
// the source stream is caught here instead of crashing the process.
import fs from 'node:fs';
import { Readable } from 'node:stream';
import { cors } from '../lib/http.mjs';
import { parseRange } from '../lib/range.mjs';

const UA = 'media-server/1.0';

export function serveFile(req, res, { file, mime }) {
  let stat;
  try { stat = fs.statSync(file); } catch { res.writeHead(404, cors()).end('not found'); return; }
  const range = parseRange(req.headers.range, stat.size);
  if (range === null) { res.writeHead(416, cors({ 'content-range': `bytes */${stat.size}` })).end(); return; }
  const { start, end, status } = range;
  const headers = cors({
    'accept-ranges': 'bytes',
    'content-length': String(end - start + 1),
    'content-type': mime || 'application/octet-stream',
  });
  if (status === 206) headers['content-range'] = `bytes ${start}-${end}/${stat.size}`;
  res.writeHead(status, headers);
  if (req.method === 'HEAD') return res.end();
  const stream = fs.createReadStream(file, { start, end });
  const cleanup = () => { try { stream.destroy(); } catch {} };
  stream.on('error', () => { cleanup(); try { res.destroy(); } catch {} });
  res.on('close', cleanup);
  stream.pipe(res);
}

export async function serveUrl(req, res, { url, mime }) {
  const ctrl = new AbortController();
  res.on('close', () => ctrl.abort());
  const headers = { 'User-Agent': UA };
  if (req.headers.range) headers.range = req.headers.range;
  // Abort if the origin doesn't start responding in 20s; cleared once headers arrive so it never
  // cuts off an in-progress stream.
  let connectTimer = setTimeout(() => ctrl.abort(), 20000);
  let up;
  try { up = await fetch(url, { headers, redirect: 'follow', signal: ctrl.signal }); }
  catch { clearTimeout(connectTimer); if (!ctrl.signal.aborted) res.writeHead(502, cors()).end('upstream failed'); return; }
  clearTimeout(connectTimer);

  const relay = cors();
  for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag', 'last-modified']) {
    const v = up.headers.get(h); if (v) relay[h] = v;
  }
  if (mime) relay['content-type'] = mime;              // real container beats a generic octet-stream
  if (!relay['accept-ranges']) relay['accept-ranges'] = 'bytes';
  res.writeHead(up.status, relay);
  if (req.method === 'HEAD' || !up.body) return res.end();

  const body = Readable.fromWeb(up.body);
  const cleanup = () => { try { body.destroy(); } catch {} };
  body.on('error', () => { cleanup(); try { res.destroy(); } catch {} });
  res.on('error', cleanup);
  res.on('close', cleanup);
  body.pipe(res);
}
