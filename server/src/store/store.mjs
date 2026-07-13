// Persistence: single-user watch progress + library lists, as a zero-dependency JSON store.
// Writes are debounced and atomic (temp file + rename, previous good copy kept as .bak) so a
// crash or full disk mid-write can never truncate the live store to nothing.
import fs from 'node:fs';
import path from 'node:path';
import { CFG } from '../config.mjs';

const STORE_FILE = path.join(CFG.DATA_DIR, 'store.json');
let store = { progress: {}, lists: {} };

export function load() {
  for (const f of [STORE_FILE, STORE_FILE + '.bak']) {
    try { store = JSON.parse(fs.readFileSync(f, 'utf8')); break; }
    catch { store = { progress: {}, lists: {} }; }
  }
  store.progress ||= {};
  store.lists ||= {};
  if (!store.lists.watchlist) {
    store.lists.watchlist = { id: 'watchlist', name: 'Watchlist', builtin: true, items: [] };
  }
  return store;
}

let saveTimer = null;
function save() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      fs.mkdirSync(CFG.DATA_DIR, { recursive: true });
      const tmp = STORE_FILE + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(store));
      if (fs.existsSync(STORE_FILE)) { try { fs.copyFileSync(STORE_FILE, STORE_FILE + '.bak'); } catch {} }
      fs.renameSync(tmp, STORE_FILE);
    } catch (e) { console.error('store save failed', e.message); }
  }, 400);
}

const progKey = (r) => `${r.type}:${r.id}` + (r.type === 'tv' ? `:${r.season}:${r.episode}` : '');

// ---- watch progress ----
export function getProgress() { return store.progress; }
export function putProgress(r) {
  if (!r || !r.id || !r.type) return { ok: false };
  store.progress[progKey(r)] = { ...r, at: Date.now() };
  save();
  return { ok: true };
}
export function deleteProgress(r) { delete store.progress[progKey(r)]; save(); return { ok: true }; }

// ---- library (watchlist) ----
export function getLibrary() { return store.lists.watchlist.items; }
export function addToLibrary(item) {
  if (!item || !item.id) return { ok: false };
  const items = store.lists.watchlist.items;
  if (!items.some((x) => x.id === item.id)) items.unshift(item);
  save();
  return { ok: true };
}
export function removeFromLibrary(id) {
  store.lists.watchlist.items = store.lists.watchlist.items.filter((x) => x.id !== id);
  save();
  return { ok: true };
}
