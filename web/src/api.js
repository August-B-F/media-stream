// Thin client for the media-server API. Same-origin in production (the server serves the built
// SPA); proxied to :3000 in dev via vite.config.js. The AUTH token gates the writable endpoints
// (progress, library); browse and playback URLs are signed by the server and need no header.
const TOKEN_KEY = 'media-server.token';
export const getToken = () => localStorage.getItem(TOKEN_KEY) || '';
export const setToken = (t) => localStorage.setItem(TOKEN_KEY, t);

async function req(pathname, { method = 'GET', body, auth = false } = {}) {
  const headers = {};
  if (body) headers['content-type'] = 'application/json';
  if (auth) headers.authorization = `Bearer ${getToken()}`;
  const res = await fetch(pathname, { method, headers, body: body ? JSON.stringify(body) : undefined });
  if (!res.ok) throw new Error(`${method} ${pathname} → ${res.status}`);
  return res.json();
}

export const api = {
  catalog: (kind, type) => req(`/api/catalog?kind=${kind}&type=${type}`),
  search: (q) => req(`/api/search?q=${encodeURIComponent(q)}`),
  meta: (id, season) => req(`/api/meta?id=${encodeURIComponent(id)}${season != null ? `&season=${season}` : ''}`),
  streams: (item) => {
    const q = new URLSearchParams({
      id: item.id, type: item.type || 'movie', title: item.title || '', year: item.year || '',
    });
    if (item.season != null) q.set('season', item.season);
    if (item.episode != null) q.set('episode', item.episode);
    return req(`/api/streams?${q}`);
  },
  progress: () => req('/api/progress'),
  putProgress: (p) => req('/api/progress', { method: 'PUT', body: p, auth: true }),
  library: () => req('/api/library'),
  addLibrary: (item) => req('/api/library', { method: 'POST', body: item, auth: true }),
  removeLibrary: (id) => req('/api/library', { method: 'DELETE', body: { id }, auth: true }),
};
