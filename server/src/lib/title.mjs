// Title normalization + release-name parsing. Used to match a metadata item against files found
// by a source (e.g. matching TMDB "Sintel (2010)" to a local file "Sintel.2010.1080p.mkv").

// Fold diacritics to ASCII so accented titles match the un-accented forms filenames tend to use.
export function foldAccents(s = '') {
  return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/ø/gi, 'o').replace(/đ/gi, 'd').replace(/ł/gi, 'l')
    .replace(/æ/gi, 'ae').replace(/œ/gi, 'oe').replace(/ß/g, 'ss');
}

// A stable comparison key: lowercase, accent-folded, alphanumerics only.
export function titleKey(s = '') {
  return foldAccents(s).toLowerCase().replace(/[^a-z0-9]+/g, '');
}

// Parse a filename into { title, year, season, episode }. Everything after the first strong
// boundary token (year, SxxExx, resolution, source tag) is treated as release cruft and dropped
// from the title. Returns season/episode only for the SxxExx form.
export function parseRelease(name = '') {
  const base = name.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[._]+/g, ' ').trim();
  const se = base.match(/\bS(\d{1,2})[ ._-]?E(\d{1,3})\b/i);
  const year = base.match(/\b(19|20)\d{2}\b/);
  const boundary = base.search(/\b(S\d{1,2}E\d{1,3}|S\d{1,2}\b|(?:19|20)\d{2}\b|\d{3,4}p|bluray|web[ ._-]?dl|webrip|hdtv|x26[45]|h\.?26[45])\b/i);
  const title = (boundary > 0 ? base.slice(0, boundary) : base).trim();
  return {
    title,
    year: year ? parseInt(year[0], 10) : null,
    season: se ? parseInt(se[1], 10) : null,
    episode: se ? parseInt(se[2], 10) : null,
  };
}
