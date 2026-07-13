// Central configuration. Everything is environment-driven with working defaults so the server
// runs out of the box (no secrets required) against the bundled public-domain catalog.
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');

export const CFG = {
  PORT: parseInt(process.env.PORT || '3000', 10),

  // Bearer token that gates the writable API (progress, library). If unset, a random token is
  // generated per boot and logged — fine for local single-user use, set it explicitly to persist
  // sessions across restarts. The token also keys the HMAC that signs play/image URLs.
  AUTH_TOKEN: process.env.AUTH_TOKEN || crypto.randomBytes(16).toString('hex'),

  // Directory scanned for your own media files. Point this at your library.
  MEDIA_DIR: process.env.MEDIA_DIR || path.join(ROOT, 'media'),

  // On-disk state: watch progress, library lists, cached posters.
  DATA_DIR: process.env.DATA_DIR || path.join(ROOT, 'data'),

  // Optional TMDB browse/metadata. When unset the server serves the bundled catalog only;
  // TMDB is used purely for browse/metadata and never for source discovery.
  TMDB_KEY: process.env.TMDB_KEY || '',
};

export const AUTH_WAS_GENERATED = !process.env.AUTH_TOKEN;
