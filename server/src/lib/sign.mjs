// Signed refs: a /api/play or /api/img URL carries its payload signed, so it needs no
// Authorization header (a <video> or <img> element cannot send one). Every signed object
// embeds an `exp` (epoch ms); without it a leaked play/image URL would be a permanent open
// proxy to that resource. `now` is passed into verify (never read from the clock here) so the
// function stays pure and deterministically testable.
import crypto from 'node:crypto';

export function signRef(secret, obj, expEpochMs) {
  const p = Buffer.from(JSON.stringify({ ...obj, exp: expEpochMs })).toString('base64url');
  const t = crypto.createHmac('sha256', secret).update(p).digest('hex').slice(0, 32);
  return { p, t };
}

export function verifyRef(secret, p, t, now) {
  if (!p || !t) return null;
  const exp = crypto.createHmac('sha256', secret).update(p).digest('hex').slice(0, 32);
  const a = Buffer.from(t), b = Buffer.from(exp);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null; // forged / truncated tag
  let obj;
  try { obj = JSON.parse(Buffer.from(p, 'base64url').toString()); } catch { return null; }
  if (typeof obj.exp !== 'number' || now > obj.exp) return null;           // missing / expired
  return obj;
}
