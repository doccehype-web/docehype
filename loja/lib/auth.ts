import { createHash, randomBytes } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { db } from './db';

const CUSTOMER = 'dh_conta';
const ADMIN = 'dh_admin';
const sha = (t: string) => createHash('sha256').update(t).digest('hex');
const secure = () => (process.env.SITE_URL ?? '').startsWith('https://');

async function startSession(cookie: string, data: { customerId?: number; adminId?: number }, hours: number) {
  const token = randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + hours * 3600_000);
  await db.session.create({ data: { id: sha(token), expiresAt, ...data } });
  (await cookies()).set(cookie, token, { httpOnly: true, sameSite: 'lax', secure: secure(), path: '/', expires: expiresAt });
}
async function readSession(cookie: string) {
  const token = (await cookies()).get(cookie)?.value;
  if (!token) return null;
  const s = await db.session.findUnique({ where: { id: sha(token) }, include: { customer: true, admin: true } });
  return s && s.expiresAt > new Date() ? s : null;
}
async function endSession(cookie: string) {
  const jar = await cookies();
  const token = jar.get(cookie)?.value;
  if (token) await db.session.deleteMany({ where: { id: sha(token) } });
  jar.delete(cookie);
}

export const loginCustomer = (id: number) => startSession(CUSTOMER, { customerId: id }, 24 * 30);
export const logoutCustomer = () => endSession(CUSTOMER);
export const getCustomer = cache(async () => (await readSession(CUSTOMER))?.customer ?? null);
export async function requireCustomer() {
  return (await getCustomer()) ?? redirect('/conta');
}

export const loginAdmin = (id: number) => startSession(ADMIN, { adminId: id }, 12);
export const logoutAdmin = () => endSession(ADMIN);
export const getAdmin = cache(async () => {
  const a = (await readSession(ADMIN))?.admin;
  return a?.active ? a : null;
});
/** Toda página e toda ação do painel precisa chamar isto. */
export async function requireAdmin(onlyAdmin = false) {
  const a = await getAdmin();
  if (!a) redirect('/admin/login');
  if (onlyAdmin && a.role !== 'admin') redirect('/admin?erro=Acesso+restrito+a+administradores');
  return a;
}

/** IP do visitante, sem confiar em cabeçalhos que o próprio visitante consegue forjar.
 *  - Atrás do Cloudflare (TRUST_CLOUDFLARE=1): vale cf-connecting-ip.
 *  - Só com o proxy do Coolify (Traefik): ele ACRESCENTA o IP real ao fim de x-forwarded-for,
 *    então o último item é o confiável (o primeiro é o que o cliente mandou). */
export async function clientIp() {
  const h = await headers();
  if (process.env.TRUST_CLOUDFLARE === '1') {
    const cf = h.get('cf-connecting-ip');
    if (cf) return cf;
  }
  const forwarded = h.get('x-forwarded-for')?.split(',').map((s) => s.trim()).filter(Boolean);
  return forwarded?.at(-1) ?? h.get('x-real-ip') ?? 'local';
}
/** true = pode prosseguir. Limita tentativas por chave dentro da janela.
 *  Uma única instrução SQL (atômica): pedidos simultâneos não furam o limite. */
export async function rateLimit(key: string, max: number, windowSec: number) {
  // O Prisma grava datas como "timestamp" em UTC: por isso NOW() é convertido para UTC aqui.
  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("key", "count", "resetAt")
    VALUES (${key}, 1, (NOW() AT TIME ZONE 'UTC') + (${windowSec}::double precision * INTERVAL '1 second'))
    ON CONFLICT ("key") DO UPDATE SET
      "count"   = CASE WHEN "RateLimit"."resetAt" < (NOW() AT TIME ZONE 'UTC') THEN 1 ELSE "RateLimit"."count" + 1 END,
      "resetAt" = CASE WHEN "RateLimit"."resetAt" < (NOW() AT TIME ZONE 'UTC') THEN (NOW() AT TIME ZONE 'UTC') + (${windowSec}::double precision * INTERVAL '1 second') ELSE "RateLimit"."resetAt" END
    RETURNING "count"`;
  return rows[0].count <= max;
}
