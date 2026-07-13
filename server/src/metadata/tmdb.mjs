// TMDB metadata provider — browse and per-title detail only. This module never discovers or
// resolves anything playable; it exists purely to give catalog rows and detail pages rich data
// (posters, cast, episodes). Playback always comes from the source layer (see ../sources).
//
// Enabled only when CFG.TMDB_KEY is set. Responses are cached in memory with a TTL by endpoint
// class (search short, trending/discover medium, per-title detail long) so browsing doesn't
// re-hit the API on every screen. Images are proxied and signed via imgUrl so the client never
// needs the API key and posters can be disk-cached server-side.
import { fetchT } from '../lib/http.mjs';
import { CFG } from '../config.mjs';

const TMDB = 'https://api.themoviedb.org/3';
const UA = 'media-server/1.0';

export const tmdbEnabled = () => !!CFG.TMDB_KEY;

const cache = new Map();
const ttlFor = (key) => /\/(search|find)\//.test(key) ? 5 * 60e3
  : /trending|popular|discover|airing_today|on_the_air|now_playing|top_rated/.test(key) ? 30 * 60e3
  : 6 * 3600e3;

async function tmdb(p, params = {}) {
  if (!CFG.TMDB_KEY) throw new Error('TMDB_KEY missing');
  const ck = p + '?' + JSON.stringify(params);
  const hit = cache.get(ck);
  if (hit && Date.now() - hit.at < ttlFor(ck)) return hit.data;
  const u = new URL(TMDB + p);
  u.searchParams.set('api_key', CFG.TMDB_KEY);
  for (const [k, v] of Object.entries(params)) if (v != null && v !== '') u.searchParams.set(k, v);
  const res = await fetchT(u, { headers: { 'User-Agent': UA, accept: 'application/json' } });
  if (!res.ok) throw new Error(`tmdb ${res.status}`);
  const data = await res.json();
  if (cache.size > 3000) cache.clear();
  cache.set(ck, { at: Date.now(), data });
  return data;
}

// The client receives signed /api/img URLs, not raw TMDB CDN paths. imgSigner is injected from
// index.mjs so this module doesn't need to know the signing secret.
let imgSigner = () => null;
export function setImgSigner(fn) { imgSigner = fn; }

function normalize(m, fallbackType) {
  const type = m.media_type === 'tv' || m.media_type === 'movie' ? m.media_type
    : (fallbackType || (m.first_air_date ? 'tv' : 'movie'));
  const date = m.release_date || m.first_air_date || '';
  return {
    id: `tmdb:${type}:${m.id}`,
    provider: 'tmdb', type,
    title: m.title || m.name || '',
    year: date ? date.slice(0, 4) : null,
    rating: m.vote_average ? +m.vote_average.toFixed(1) : null,
    poster: imgSigner(m.poster_path, 'w342'),
    backdrop: imgSigner(m.backdrop_path, 'w1280'),
    overview: m.overview || '',
  };
}
const isTitle = (m) => (m.media_type ? m.media_type !== 'person' : true)
  && m.adult !== true && (m.poster_path || m.backdrop_path);

export async function catalog({ kind = 'trending', type = 'movie', page = 1 } = {}) {
  let p;
  if (kind === 'top') p = `/${type}/top_rated`;
  else if (kind === 'now') p = type === 'tv' ? '/tv/on_the_air' : '/movie/now_playing';
  else if (kind === 'popular') p = `/${type}/popular`;
  else p = `/trending/${type}/week`;
  const d = await tmdb(p, { page, include_adult: false });
  return (d.results || []).filter(isTitle).map((m) => normalize(m, type));
}

export async function search(q, page = 1) {
  const d = await tmdb('/search/multi', { query: q, page, include_adult: false });
  return (d.results || []).filter(isTitle).map((m) => normalize(m));
}

// tmdbId splits the `tmdb:<type>:<n>` provider id back into its parts.
function tmdbId(id) {
  const m = /^tmdb:(movie|tv):(\d+)$/.exec(id);
  return m ? { type: m[1], n: m[2] } : null;
}

export async function meta(id, season) {
  const t = tmdbId(id);
  if (!t) throw new Error('not a tmdb id');
  const d = await tmdb(`/${t.type}/${t.n}`, { append_to_response: 'credits,recommendations' });
  const out = {
    ...normalize(d, t.type),
    genres: (d.genres || []).map((g) => g.name),
    runtime: d.runtime || (Array.isArray(d.episode_run_time) ? d.episode_run_time[0] : null) || null,
    tagline: d.tagline || '',
    cast: (d.credits?.cast || []).slice(0, 16).map((c) => ({
      name: c.name, character: c.character || '', photo: imgSigner(c.profile_path, 'w185'),
    })),
    related: (d.recommendations?.results || []).filter(isTitle).slice(0, 12).map((m) => normalize(m, t.type)),
  };
  if (t.type === 'tv') {
    const seasons = (d.seasons || []).filter((s) => s.season_number > 0);
    out.seasons = seasons.map((s) => ({ season: s.season_number, name: s.name, episodes: s.episode_count }));
    const want = season != null ? +season : (seasons[0]?.season_number ?? 1);
    out.season = want;
    try {
      const sd = await tmdb(`/tv/${t.n}/season/${want}`);
      out.episodes = (sd.episodes || []).map((e) => ({
        season: e.season_number, episode: e.episode_number,
        title: e.name || `Episode ${e.episode_number}`, overview: e.overview || '',
        still: imgSigner(e.still_path, 'w300'), air_date: e.air_date || null,
      }));
    } catch { out.episodes = []; }
  }
  return out;
}

// Raw image path passthrough for the signed /api/img proxy to fetch from the TMDB CDN.
export async function fetchImage(size, tmdbPath) {
  const res = await fetchT(`https://image.tmdb.org/t/p/${size}${tmdbPath}`, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`img ${res.status}`);
  return { bytes: Buffer.from(await res.arrayBuffer()), type: res.headers.get('content-type') || 'image/jpeg' };
}
