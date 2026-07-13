// Local media library source.
//
// Scans CFG.MEDIA_DIR for video files, parses each filename into title/year/season/episode, and
// exposes them two ways: as catalog items (so your own library shows up in browse) and as
// resolvable streams (so a metadata item from any provider can be matched to a local file and
// played). Matching is by normalized title, with year and SxxExx used to disambiguate when
// present. Streams are `kind: 'file'` — the play endpoint range-reads them straight off disk.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { CFG } from '../config.mjs';
import { mimeOf, VIDEO_RE } from '../lib/range.mjs';
import { parseRelease, titleKey } from '../lib/title.mjs';

const NAME = 'local';

// index: itemId -> { item, files: [{ id, file, size, quality, season, episode }] }
let index = new Map();
// key -> itemId, for matching foreign metadata items (titleKey [+ year])
let byTitle = new Map();
let scannedAt = 0;

function walk(dir, out = [], depth = 0) {
  if (depth > 6) return out;
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, out, depth + 1);
    else if (e.isFile() && VIDEO_RE.test(e.name)) out.push(full);
  }
  return out;
}

const qualityOf = (name) => (name.match(/\b(2160p|1080p|720p|480p)\b/i) || [])[1]?.toLowerCase() || null;

export function scan() {
  const files = walk(CFG.MEDIA_DIR);
  const nextIndex = new Map();
  const nextByTitle = new Map();
  for (const file of files) {
    const base = path.basename(file);
    const rel = parseRelease(base);
    if (!rel.title) continue;
    const type = rel.season != null ? 'tv' : 'movie';
    const key = titleKey(rel.title);
    const itemId = `local:${type}:${key}${rel.year ? ':' + rel.year : ''}`;
    let stat; try { stat = fs.statSync(file); } catch { continue; }
    let entry = nextIndex.get(itemId);
    if (!entry) {
      entry = {
        item: {
          id: itemId, provider: NAME, type,
          title: rel.title.replace(/\b\w/g, (c) => c.toUpperCase()).trim(),
          year: rel.year ? String(rel.year) : null,
          overview: '', poster: null, backdrop: null,
        },
        files: [],
      };
      nextIndex.set(itemId, entry);
      nextByTitle.set(key, itemId);
      if (rel.year) nextByTitle.set(`${key}:${rel.year}`, itemId);
    }
    entry.files.push({
      id: crypto.createHash('sha1').update(file).digest('hex').slice(0, 12),
      file, size: stat.size, quality: qualityOf(base),
      season: rel.season, episode: rel.episode,
      label: `${qualityOf(base) || 'source'} · local file · ${base}`,
    });
  }
  index = nextIndex;
  byTitle = nextByTitle;
  scannedAt = Date.now();
  return { items: index.size, files };
}

// Re-scan lazily at most once a minute so browse reflects newly added files without a restart.
function fresh() { if (Date.now() - scannedAt > 60e3) scan(); }

export async function items() {
  fresh();
  return [...index.values()].map((e) => e.item);
}

export async function find(item) {
  fresh();
  // Direct hit: the item already belongs to this source.
  let entry = index.get(item.id);
  // Cross-provider match (e.g. a TMDB item): match on title, prefer a year match.
  if (!entry) {
    const key = titleKey(item.title || '');
    const id = (item.year && byTitle.get(`${key}:${item.year}`)) || byTitle.get(key);
    if (id) entry = index.get(id);
  }
  if (!entry) return [];
  let files = entry.files;
  // For episodic content, narrow to the requested SxxExx when the item carries one.
  if (item.type === 'tv' && item.season != null && item.episode != null) {
    const hit = files.filter((f) => f.season === +item.season && f.episode === +item.episode);
    if (hit.length) files = hit;
  }
  return files
    .slice()
    .sort((a, b) => (b.size || 0) - (a.size || 0))
    .map((f) => ({
      id: `${NAME}:${f.id}`,
      label: f.label,
      quality: f.quality,
      kind: 'file',
      file: f.file,
      mime: mimeOf(f.file),
      size: f.size,
    }));
}

export const name = NAME;
