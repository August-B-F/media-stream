// HTTP Range parsing and MIME inference, shared by the local-file server and the remote proxy.

// Parse a Range header against a known total size. Returns {start, end, status} — 206 for a real
// range, 200 for "no header = whole file" — or null when the range is malformed / out of bounds
// and the caller should fall back to letting the upstream answer it. Handles the suffix form
// `bytes=-N` that players emit to probe a container's trailing seek index.
export function parseRange(header, total) {
  if (!total || total <= 0) return null;
  if (!header) return { start: 0, end: total - 1, status: 200 };
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(header).trim());
  if (!m || (m[1] === '' && m[2] === '')) return null;
  let start, end;
  if (m[1] === '') {
    const n = parseInt(m[2], 10);
    if (!n) return null;
    start = Math.max(0, total - n); end = total - 1;
  } else {
    start = parseInt(m[1], 10);
    end = m[2] === '' ? total - 1 : Math.min(parseInt(m[2], 10), total - 1);
  }
  if (start >= total || start > end) return null;
  return { start, end, status: 206 };
}

const MIME = {
  '.mkv': 'video/x-matroska', '.mp4': 'video/mp4', '.m4v': 'video/mp4',
  '.webm': 'video/webm', '.avi': 'video/x-msvideo', '.mov': 'video/quicktime',
  '.m3u8': 'application/vnd.apple.mpegurl', '.ts': 'video/mp2t',
};
export function mimeOf(name = '') {
  const dot = name.lastIndexOf('.');
  return dot < 0 ? '' : (MIME[name.slice(dot).toLowerCase()] || '');
}

export const VIDEO_RE = /\.(mkv|mp4|m4v|webm|avi|mov)$/i;
