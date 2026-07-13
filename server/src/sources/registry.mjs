// Source registry — the single place sources are wired in.
//
// Register a module that implements the Source interface (see source.mjs) and it contributes to
// both browse (`allItems`) and playback (`resolveStreams`). Order matters only for browse
// grouping and stream ranking preference; each source is independent and failure-isolated.
import * as localLibrary from './localLibrary.mjs';
import * as publicDomain from './publicDomain.mjs';

const SOURCES = [localLibrary, publicDomain];

export function sources() { return SOURCES; }

// Catalog rows contributed by every source, flattened. Used when TMDB browse is disabled, and to
// surface your own library / the public-domain catalog alongside TMDB rows.
export async function allItems(opts = {}) {
  const lists = await Promise.all(SOURCES.map(async (s) => {
    try { return await s.items(opts); } catch { return []; }
  }));
  return lists.flat();
}

// Resolve an item to every playable stream any source can offer, best-first. Streams are tagged
// with the source name so the client can label them. A source that has nothing returns [].
export async function resolveStreams(item) {
  const groups = await Promise.all(SOURCES.map(async (s) => {
    try { return (await s.find(item)).map((st) => ({ ...st, source: s.name })); }
    catch { return []; }
  }));
  const flat = groups.flat();
  const rank = { '2160p': 4, '1080p': 3, '800p': 2, '720p': 2, '480p': 1 };
  return flat.sort((a, b) => (rank[b.quality] || 0) - (rank[a.quality] || 0));
}
