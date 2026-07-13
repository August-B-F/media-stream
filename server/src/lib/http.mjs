// Small HTTP helpers used across the server.
import zlib from 'node:zlib';

// Every metadata/network call gets a hard timeout so a hung upstream can't stall a request for
// minutes. The byte-stream proxy manages its own connect timeout separately.
export async function fetchT(url, opts = {}, ms = 15000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try { return await fetch(url, { ...opts, signal: opts.signal || ctrl.signal }); }
  finally { clearTimeout(t); }
}

export function cors(extra) {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS',
    'access-control-allow-headers': 'authorization,content-type,range',
    'access-control-expose-headers': 'content-range,accept-ranges,content-length',
    ...extra,
  };
}

// JSON responder. gzips bodies over ~1KB when the client accepts it; never touches the byte
// stream or image routes (those don't go through here).
export function send(res, code, obj) {
  const body = Buffer.from(JSON.stringify(obj));
  const ae = (res.req && res.req.headers['accept-encoding']) || '';
  if (body.length >= 1024 && /\bgzip\b/.test(ae)) {
    const gz = zlib.gzipSync(body);
    res.writeHead(code, cors({ 'content-type': 'application/json', 'content-encoding': 'gzip', vary: 'accept-encoding' }));
    return res.end(gz);
  }
  res.writeHead(code, cors({ 'content-type': 'application/json', vary: 'accept-encoding' }));
  res.end(body);
}

export function readBody(req) {
  return new Promise((resolve) => {
    let b = '';
    req.on('data', (c) => { b += c; if (b.length > 1e6) req.destroy(); });
    req.on('end', () => { try { resolve(b ? JSON.parse(b) : {}); } catch { resolve({}); } });
  });
}
