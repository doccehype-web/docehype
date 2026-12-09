// Carrinhos salvos e lembretes de recuperação por e-mail.
import { randomBytes } from 'node:crypto';
import { db } from './db';
import { sendEmail } from './email';
import { getSettings, type Settings } from './settings';
import { brl } from './format';

export type SavedLine = { variantId: number; qty: number; box?: string };
export const MAX_EMAILS = 3;
const GAP_HOURS = 12;

export const validToken = (t: unknown): t is string => typeof t === 'string' && /^[a-f0-9]{32,64}$/.test(t);
const isEmail = (v: string) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(v);
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function cleanLines(raw: unknown): SavedLine[] {
  return (Array.isArray(raw) ? raw : []).slice(0, 60).flatMap((l) => {
    const variantId = Number(l?.variantId), qty = Math.min(99, Math.floor(Number(l?.qty)));
    if (!Number.isInteger(variantId) || variantId <= 0 || variantId > 2_000_000_000 || !(qty > 0)) return [];
    const box = typeof l?.box === 'string' ? l.box.trim().slice(0, 64) : '';
    return [box ? { variantId, qty: 1, box } : { variantId, qty }];
  });
}
export function parseLines(json: string): SavedLine[] {
  try { return cleanLines(JSON.parse(json)); } catch { return []; }
}

/** Nome, foto e preço atuais das linhas (o preço nunca vem do navegador). */
export async function describeLines(lines: SavedLine[]) {
  const variants = await db.variant.findMany({ where: { id: { in: lines.map((l) => l.variantId) } }, include: { product: { select: { name: true } } } });
  const byId = new Map(variants.map((v) => [v.id, v]));
  return lines.flatMap((l) => {
    const v = byId.get(l.variantId);
    if (!v) return [];
    return [{ name: v.name === 'Único' ? v.product.name : `${v.product.name} - ${v.name}`, qty: l.qty, price: v.price, total: v.price * l.qty }];
  });
}

/** Quem pediu para não receber continua registrado: o registro sai das listas e solta o código do navegador. */
const retire = (id: number) => db.savedCart.update({ where: { id }, data: { token: randomBytes(24).toString('hex'), items: '[]', total: 0, updatedAt: new Date(0) } });

export const STAGES: Record<string, string> = { carrinho: 'Só adicionou ao carrinho', checkout: 'Foi ao checkout', pagamento: 'Chegou no pagamento' };
const STAGE_ORDER = Object.keys(STAGES);

export async function syncCart(input: { token: string; items: unknown; email?: unknown; name?: unknown; phone?: unknown; stage?: unknown }, customer?: { email: string | null; name: string; phone: string } | null) {
  const lines = cleanLines(input.items);
  let current = await db.savedCart.findUnique({ where: { token: input.token } });
  if (current?.orderCode) return; // já virou pedido
  if (!lines.length) {
    if (current?.optOut && current.email) await retire(current.id);
    else if (current) await db.savedCart.delete({ where: { id: current.id } });
    return;
  }

  const typedEmail = String(input.email ?? '').trim().toLowerCase().slice(0, 120);
  const email = (isEmail(typedEmail) ? typedEmail : '') || customer?.email?.toLowerCase() || current?.email || '';
  const name = String(input.name ?? '').trim().slice(0, 80) || customer?.name || current?.name || '';
  const phone = String(input.phone ?? '').replace(/\D/g, '').slice(0, 11) || customer?.phone || current?.phone || '';
  const items = JSON.stringify(lines);
  if (current?.optOut && current.email && current.email !== email) { await retire(current.id); current = null; } // outra pessoa no mesmo navegador
  // A etapa só avança (voltar ao carrinho não apaga que a pessoa já chegou no pagamento).
  const stage = STAGE_ORDER[Math.max(0, STAGE_ORDER.indexOf(current?.stage ?? ''), STAGE_ORDER.indexOf(String(input.stage ?? '')))];
  if (current && current.items === items && current.email === email && current.name === name && current.phone === phone && current.stage === stage) return;
  const total = (await describeLines(lines)).reduce((s, l) => s + l.total, 0);
  const data = { email, name, phone, items, total, stage, updatedAt: new Date() };
  await db.savedCart.upsert({ where: { token: input.token }, create: { token: input.token, ...data }, update: data });
}

/** Chamado quando o pedido é criado: o carrinho (e outros abertos do mesmo e-mail) deixam de estar abandonados. */
export async function markOrdered(token: unknown, email: string, orderCode: string) {
  const OR = [...(validToken(token) ? [{ token }] : []), ...(email ? [{ email }] : [])];
  if (OR.length) await db.savedCart.updateMany({ where: { orderCode: '', OR }, data: { orderCode, orderedAt: new Date() } });
}

export const siteUrl = () => {
  const u = (process.env.SITE_URL ?? '').replace(/\/$/, '');
  return /^https?:\/\//.test(u) ? u : '';
};
export const recoveryLink = (token: string) => `${siteUrl()}/carrinho?recuperar=${token}&utm_source=recuperacao`;

export function cartEmailHtml(c: { token: string; name: string }, items: { name: string; qty: number; total: number }[], s: Settings) {
  // Só o primeiro nome, e só letras: o campo é digitado pelo visitante.
  const first = c.name.trim().split(/\s+/)[0]?.replace(/[^\p{L}'-]/gu, '').slice(0, 30);
  const rows = items.map((i) => `<tr><td style="padding:5px 0">${i.qty}× ${esc(i.name)}</td><td style="padding:5px 0;text-align:right">${brl(i.total)}</td></tr>`).join('');
  const coupon = s.cartCoupon ? `<p style="background:#fff2c9;border:2px dashed #24130a;border-radius:12px;padding:10px 14px;text-align:center">Use o cupom <strong style="font-size:18px">${esc(s.cartCoupon)}</strong> ao finalizar.</p>` : '';
  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:540px;margin:auto;padding:24px;background:#fff7e6;color:#24130a;border:3px solid #24130a;border-radius:18px">
<h1 style="margin:0 0 10px;font-size:22px">${first ? `Oi, ${esc(first)}!` : 'Oi!'}</h1>
<p style="margin:0 0 14px">${esc(s.cartText)}</p>
<table style="width:100%;border-collapse:collapse;border-top:2px dashed #dcc393;border-bottom:2px dashed #dcc393">${rows}<tr><td style="padding:8px 0;font-weight:800">Total dos produtos</td><td style="padding:8px 0;text-align:right;font-weight:800">${brl(items.reduce((a, i) => a + i.total, 0))}</td></tr></table>
${coupon}
<p style="margin:22px 0;text-align:center"><a href="${esc(recoveryLink(c.token))}" style="background:#d4330a;color:#fff;font-weight:800;text-decoration:none;padding:14px 28px;border-radius:99px;border:3px solid #24130a;display:inline-block">Voltar para o meu carrinho</a></p>
<p style="font-size:12px;color:#5a3d2b;margin-top:22px">${esc(s.storeName)} · Você recebeu este lembrete porque começou uma compra na nossa loja. Preços e estoque podem mudar.<br><a href="${esc(`${siteUrl()}/carrinho/parar?t=${c.token}`)}" style="color:#5a3d2b">Não quero mais receber lembretes</a></p></div>`;
}

/** Envia um lembrete. A contagem é reservada antes do envio para dois disparos juntos não duplicarem o e-mail. */
export async function sendReminder(id: number): Promise<{ ok: boolean; error?: string }> {
  const c = await db.savedCart.findUnique({ where: { id } });
  if (!c || c.orderCode) return { ok: false, error: 'Esse carrinho já virou pedido ou não existe mais.' };
  if (!c.email) return { ok: false, error: 'Carrinho sem e-mail.' };
  if (!siteUrl()) return { ok: false, error: 'Defina a variável SITE_URL no servidor para montar o link do e-mail.' };
  if (await db.savedCart.count({ where: { email: c.email, optOut: true } })) return { ok: false, error: 'Essa pessoa pediu para não receber lembretes.' };
  if (c.emailsSent >= MAX_EMAILS) return { ok: false, error: `Limite de ${MAX_EMAILS} lembretes por carrinho.` };
  const recent = new Date(Date.now() - GAP_HOURS * 3600_000);
  if (await db.savedCart.count({ where: { email: c.email, lastEmailAt: { gt: recent } } })) return { ok: false, error: `Essa pessoa já recebeu um lembrete nas últimas ${GAP_HOURS} horas.` };
  if (await db.order.count({ where: { customer: { email: c.email }, createdAt: { gt: c.updatedAt } } })) return { ok: false, error: 'Essa pessoa fez um pedido depois desse carrinho.' };
  const items = await describeLines(parseLines(c.items));
  if (!items.length) return { ok: false, error: 'Os produtos desse carrinho não existem mais.' };

  const claimed = await db.savedCart.updateMany({ where: { id, emailsSent: c.emailsSent }, data: { emailsSent: c.emailsSent + 1, lastEmailAt: new Date() } });
  if (!claimed.count) return { ok: false, error: 'Envio já em andamento.' };
  const s = await getSettings();
  const r = await sendEmail({ to: c.email, subject: s.cartSubject, html: cartEmailHtml(c, items, s) });
  if (r.ok) return { ok: true };
  await db.savedCart.update({ where: { id }, data: { emailsSent: c.emailsSent, lastEmailAt: c.lastEmailAt } });
  return { ok: false, error: r.skipped ? 'E-mail não configurado: preencha a chave do Resend e o remetente em Integrações.' : 'O Resend recusou o envio. Veja os logs.' };
}

let lastRun = 0;
/** Lembrete automático (um por carrinho). Roda no máximo a cada 10 minutos, aproveitando as visitas e o agendamento. */
export async function maybeRemind() {
  if (Date.now() - lastRun < 600_000) return 0;
  lastRun = Date.now();
  try {
    const s = await getSettings();
    if (s.cartAuto !== '1') return 0;
    const hours = Math.max(1, Number(s.cartHours) || 3);
    const carts = await db.savedCart.findMany({
      where: { orderCode: '', optOut: false, emailsSent: 0, email: { not: '' }, updatedAt: { lt: new Date(Date.now() - hours * 3600_000), gt: new Date(Date.now() - 7 * 86400_000) } },
      orderBy: { updatedAt: 'desc' }, take: 20, select: { id: true },
    });
    let sent = 0;
    for (const c of carts) if ((await sendReminder(c.id)).ok) sent++;
    return sent;
  } catch (e) {
    console.error('[carrinhos]', e);
    return 0;
  }
}
