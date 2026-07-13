import { test } from 'node:test';
import assert from 'node:assert/strict';
import { signRef, verifyRef } from '../src/lib/sign.mjs';
import { parseRange, mimeOf } from '../src/lib/range.mjs';
import { parseRelease, titleKey } from '../src/lib/title.mjs';

test('signRef / verifyRef round-trips and rejects tampering + expiry', () => {
  const secret = 'k';
  const { p, t } = signRef(secret, { kind: 'url', url: 'x' }, 10_000);
  assert.deepEqual(verifyRef(secret, p, t, 5_000), { kind: 'url', url: 'x', exp: 10_000 });
  assert.equal(verifyRef(secret, p, t, 20_000), null);            // expired
  assert.equal(verifyRef(secret, p, t.slice(0, -1) + '0', 5_000), null); // forged tag
  assert.equal(verifyRef('other', p, t, 5_000), null);            // wrong secret
});

test('parseRange handles whole-file, ranges, suffix, and out-of-bounds', () => {
  assert.deepEqual(parseRange(undefined, 100), { start: 0, end: 99, status: 200 });
  assert.deepEqual(parseRange('bytes=0-9', 100), { start: 0, end: 9, status: 206 });
  assert.deepEqual(parseRange('bytes=90-', 100), { start: 90, end: 99, status: 206 });
  assert.deepEqual(parseRange('bytes=-10', 100), { start: 90, end: 99, status: 206 }); // suffix probe
  assert.equal(parseRange('bytes=200-300', 100), null);          // out of bounds
  assert.equal(parseRange('bytes=abc', 100), null);              // malformed
});

test('mimeOf maps common containers', () => {
  assert.equal(mimeOf('Sintel.2010.mkv'), 'video/x-matroska');
  assert.equal(mimeOf('movie.mp4'), 'video/mp4');
  assert.equal(mimeOf('readme.txt'), '');
});

test('parseRelease extracts title / year / SxxExx', () => {
  assert.deepEqual(parseRelease('Sintel.2010.1080p.BluRay.mkv'), { title: 'Sintel', year: 2010, season: null, episode: null });
  const tv = parseRelease('Some.Show.S02E05.720p.WEB-DL.mkv');
  assert.equal(tv.title, 'Some Show');
  assert.equal(tv.season, 2);
  assert.equal(tv.episode, 5);
});

test('titleKey normalizes accents and punctuation', () => {
  assert.equal(titleKey('Amélie'), titleKey('Amelie'));
  assert.equal(titleKey('WALL·E (2008)'), 'walle2008');
});
