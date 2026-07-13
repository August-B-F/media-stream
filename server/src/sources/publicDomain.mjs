// Public-domain / open-license source.
//
// A pluggable source that resolves to freely-licensed films hosted on the Internet Archive. It
// ships with a small curated catalog of Blender Foundation open movies (all Creative Commons
// Attribution) so the platform streams real content end-to-end out of the box, with no key and
// nothing to configure. Streams are `kind: 'url'` and served through the range-aware proxy.
//
// SCOPE / HONESTY: the curated list below is the whole catalog — this is intentionally a small,
// known-good set. A live Internet Archive *search* integration (querying archive.org's
// advancedsearch API and mapping arbitrary results to streams) is the natural extension and is
// NOT implemented here; `searchIA` is a documented stub. Everything in CATALOG genuinely plays.
import { CFG } from '../config.mjs';

// Creative Commons Attribution, Blender Foundation. Poster + stream both from the Internet Archive.
const CATALOG = [
  {
    id: 'pd:bigbuckbunny', title: 'Big Buck Bunny', year: '2008', runtime: 10,
    license: 'CC BY 3.0', quality: '720p',
    overview: 'A large, gentle rabbit deals with three rodents who torment forest creatures. The third Blender Foundation open movie, released to showcase and stress-test free 3D tooling.',
    archiveId: 'BigBuckBunny_124',
    url: 'https://archive.org/download/BigBuckBunny_124/Content/big_buck_bunny_720p_surround.mp4',
  },
  {
    id: 'pd:sintel', title: 'Sintel', year: '2010', runtime: 15,
    license: 'CC BY 3.0', quality: '2048p',
    overview: 'A lone woman searches across a harsh world for the dragon she raised as a hatchling. The Durian project, Blender Foundation.',
    archiveId: 'Sintel',
    url: 'https://archive.org/download/Sintel/sintel-2048-surround.mp4',
  },
  {
    id: 'pd:tearsofsteel', title: 'Tears of Steel', year: '2012', runtime: 12,
    license: 'CC BY 3.0', quality: '800p',
    overview: 'In a ruined future Amsterdam, a group of warriors and scientists try to save the world. Project Mango, made to develop Blender’s live-action VFX and compositing pipeline.',
    archiveId: 'tearsofsteelblendervfxopenmovie800p',
    url: 'https://archive.org/download/tearsofsteelblendervfxopenmovie800p/Tears%20of%20Steel%20-%20Blender%20VFX%20Open%20Movie%20800p.mp4',
  },
  {
    id: 'pd:elephantsdream', title: 'Elephants Dream', year: '2006', runtime: 11,
    license: 'CC BY 2.5', quality: '1080p',
    overview: 'Two characters explore a strange, self-constructing machine world. The first Blender Foundation open movie (project Orange).',
    archiveId: 'ElephantsDream',
    url: 'https://archive.org/download/ElephantsDream/ed_hd.mp4',
  },
];

const NAME = 'public-domain';

const toItem = (e) => ({
  id: e.id, provider: NAME, type: 'movie',
  title: e.title, year: e.year, overview: e.overview,
  poster: `https://archive.org/services/img/${e.archiveId}`,
  backdrop: `https://archive.org/services/img/${e.archiveId}`,
  license: e.license,
});

export async function items() {
  return CATALOG.map(toItem);
}

export async function find(item) {
  const e = CATALOG.find((x) => x.id === item.id);
  if (!e) return [];
  return [{
    id: `${NAME}:${e.id}`,
    label: `${e.quality} · Internet Archive · ${e.license}`,
    quality: e.quality,
    kind: 'url',
    url: e.url,
    mime: 'video/mp4',
  }];
}

// Richer detail for a public-domain item (used by the meta endpoint when TMDB is off).
export async function meta(id) {
  const e = CATALOG.find((x) => x.id === id);
  if (!e) return null;
  return {
    ...toItem(e), runtime: e.runtime, tagline: `${e.license} · Blender Foundation open movie`,
    genres: ['Animation', 'Short'], cast: [], related: CATALOG.filter((x) => x.id !== id).map(toItem),
  };
}

// STUB: live Internet Archive search. The intended behaviour is to query
// https://archive.org/advancedsearch.php for freely-licensed moving images, then map each hit to
// a stream via its /metadata/<id> file list. Not implemented — returns nothing so search cleanly
// degrades to the curated catalog and TMDB. Left as an explicit extension point, not a fake path.
export async function searchIA(/* query */) {
  void CFG; // config would carry a rows/collection filter here
  return [];
}

export const name = NAME;
