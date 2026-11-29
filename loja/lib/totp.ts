// Verificação em duas etapas (TOTP, RFC 6238): o mesmo código de 6 dígitos do Google Authenticator,
// Microsoft Authenticator, Authy, 1Password etc. Sem dependências: só node:crypto.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32(buf: Buffer) {
  let bits = 0, value = 0, out = '';
  for (const b of buf) {
    value = (value << 8) | b; bits += 8;
    while (bits >= 5) { out += ALPHABET[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}
function unbase32(s: string) {
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const c of s.replace(/[\s=-]/g, '').toUpperCase()) {
    const i = ALPHABET.indexOf(c);
    if (i < 0) throw new Error('Segredo inválido.');
    value = (value << 5) | i; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

export const newTotpSecret = () => base32(randomBytes(20));

function hotp(key: Buffer, counter: number, digits = 6) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = createHmac('sha1', key).update(msg).digest();
  const o = h[h.length - 1] & 15;
  const bin = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(bin % 10 ** digits).padStart(digits, '0');
}
export const totpCode = (secret: string, atMs = Date.now()) => hotp(unbase32(secret), Math.floor(atMs / 30000));

/** Confere o código (aceita 30 s para cada lado, por causa do relógio do celular).
 *  Devolve o passo aceito, ou null. "lastStep" impede reaproveitar um código já usado. */
export function verifyTotp(secret: string, code: string, lastStep?: number | null, atMs = Date.now()): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const key = unbase32(secret);
  const now = Math.floor(atMs / 30000);
  let hit: number | null = null;
  for (const d of [0, -1, 1]) {
    const step = now + d;
    const ok = timingSafeEqual(Buffer.from(hotp(key, step)), Buffer.from(code));
    if (ok && (lastStep == null || step > lastStep)) hit = step;
  }
  return hit;
}

export const otpauthUrl = (account: string, secret: string, issuer: string) =>
  `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
