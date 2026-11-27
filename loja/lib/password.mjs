// .mjs para ser usado tanto pelo app quanto pelo seed.
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

/** @param {string} pw */
export function hashPassword(pw) {
  const salt = randomBytes(16).toString('hex');
  return `scrypt$${salt}$${scryptSync(pw, salt, 64).toString('hex')}`;
}

/** @param {string} pw @param {string | null | undefined} stored */
export function checkPassword(pw, stored) {
  const [, salt, hash] = (stored ?? '').split('$');
  if (!salt || !hash) { scryptSync(pw, 'x', 64); return false; }
  return timingSafeEqual(scryptSync(pw, salt, 64), Buffer.from(hash, 'hex'));
}
