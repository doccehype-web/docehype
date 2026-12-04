// Mercado Pago (Checkout Pro): cria a cobrança e confere o pagamento. O cliente paga na página do Mercado Pago;
// a loja nunca recebe nem guarda dado de cartão. O valor SEMPRE vem do pedido no banco, nunca do navegador.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { db } from './db';
import { getSecret } from './integrations';
import { getSettings } from './settings';

const API = (process.env.MP_API_URL || 'https://api.mercadopago.com').replace(/\/$/, '');

export const mpConfigured = async () => !!(await getSecret('MP_ACCESS_TOKEN'));

const siteUrl = () => {
  const s = (process.env.SITE_URL ?? '').replace(/\/$/, '');
  return s.startsWith('https://') ? s : '';
};

async function mp<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getSecret('MP_ACCESS_TOKEN');
  if (!token) throw new Error('Mercado Pago não configurado.');
  const r = await fetch(`${API}${path}`, { ...init, signal: AbortSignal.timeout(12000), cache: 'no-store', headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...init.headers, Authorization: `Bearer ${token}` } });
  const text = await r.text();
  let j: any = {};
  try { j = text ? JSON.parse(text) : {}; } catch { /* sem JSON */ }
  if (!r.ok) {
    const why = [j.message, ...(Array.isArray(j.cause) ? j.cause.map((c: { code?: string | number; description?: string }) => [c.code, c.description].filter(Boolean).join(' ')) : [])].filter(Boolean).join(' | ');
    throw new Error(`Mercado Pago respondeu ${r.status}${why ? `: ${why}` : ''}`);
  }
  return j as T;
}

/** Cria a cobrança do pedido e devolve o endereço para onde o cliente vai pagar. */
export async function createCheckout(orderId: number): Promise<{ id: string; url: string }> {
  const o = await db.order.findUnique({ where: { id: orderId }, include: { customer: true } });
  if (!o) throw new Error('Pedido não encontrado.');
  if (o.status !== 'aguardando_pagamento') throw new Error('Este pedido não está aguardando pagamento.');
  const s = await getSettings();
  const base = siteUrl();
  const [first, ...rest] = (o.customer.name || o.shipName).trim().split(/\s+/);
  const cpf = o.customer.cpf.replace(/\D/g, '');
  const hours = Number(process.env.UNPAID_ORDER_HOURS) || 72;
  const pix = o.paymentMethod === 'pix';
  const back = (mp: string) => `${base}/pedido/${o.code}?t=${o.accessToken}&mp=${mp}`;

  const body = {
    // Um item só, com o total do pedido (já com cupom, desconto do Pix e frete): o valor cobrado é exatamente o do banco.
    items: [{ id: o.code, title: `Pedido ${o.code} - ${s.storeName}`.slice(0, 120), quantity: 1, currency_id: 'BRL', unit_price: o.total / 100 }],
    external_reference: o.code,
    statement_descriptor: s.storeName.replace(/[^A-Za-z0-9 ]/g, '').toUpperCase().slice(0, 13) || 'DOCEHYPE',
    payer: { name: first, surname: rest.join(' ') || first, ...(o.customer.email ? { email: o.customer.email } : {}), ...(cpf.length === 11 ? { identification: { type: 'CPF', number: cpf } } : {}) },
    // Pix: tudo fora, menos Pix. O Mercado Pago NÃO deixa excluir o saldo da conta (account_money): erro 400.
    // "Mercado Pago": cartão (e saldo da conta), sem Pix e sem boleto/lotérica.
    payment_methods: pix
      ? { excluded_payment_types: ['credit_card', 'debit_card', 'ticket', 'atm', 'prepaid_card'].map((id) => ({ id })) }
      : { excluded_payment_types: ['bank_transfer', 'ticket', 'atm'].map((id) => ({ id })), installments: Math.max(1, Math.min(12, Number(s.installmentsMax) || 12)) },
    expires: true,
    expiration_date_to: new Date(Date.now() + hours * 3600_000).toISOString(),
    metadata: { order_code: o.code },
    // O Mercado Pago só aceita endereços https para retorno e aviso. Em desenvolvimento (http) esses campos ficam de fora.
    ...(base ? { notification_url: `${base}/api/mercadopago/webhook`, back_urls: { success: back('ok'), pending: back('pendente'), failure: back('falhou') }, auto_return: 'approved' } : {}),
  };
  const pref = await mp<{ id: string; init_point: string }>('/checkout/preferences', { method: 'POST', body: JSON.stringify(body) });
  if (!pref.init_point || !/^https:\/\//.test(pref.init_point)) throw new Error('O Mercado Pago não devolveu o endereço de pagamento.');
  await db.order.update({ where: { id: o.id }, data: { paymentRef: `pref:${pref.id}` } });
  await db.orderEvent.create({ data: { orderId: o.id, text: `Cobrança criada no Mercado Pago (${pix ? 'Pix' : 'cartão'}).` } });
  return { id: pref.id, url: pref.init_point };
}

export type MpPayment = { id: number; status: string; status_detail?: string; external_reference?: string; transaction_amount: number; currency_id?: string };
export const getPayment = (id: string) => mp<MpPayment>(`/v1/payments/${encodeURIComponent(id)}`);

export type PixData = { paymentId: string; code: string; qrBase64: string; amount: number; expiresAt: string | null };

type MpPixPayment = MpPayment & { date_of_expiration?: string | null; point_of_interaction?: { transaction_data?: { qr_code?: string; qr_code_base64?: string } } };

const pixOf = (p: MpPixPayment): PixData | null => {
  const td = p.point_of_interaction?.transaction_data;
  if (!td?.qr_code) return null;
  return { paymentId: String(p.id), code: td.qr_code, qrBase64: td.qr_code_base64 ?? '', amount: p.transaction_amount, expiresAt: p.date_of_expiration ?? null };
};

/** Pix direto (sem sair da loja): cria o pagamento Pix e devolve o QR Code e o "copia e cola".
 *  O cliente não precisa de conta no Mercado Pago: paga no app do banco dele. Reaproveita o Pix já gerado enquanto ele valer. */
export async function getOrCreatePix(orderId: number): Promise<PixData> {
  const o = await db.order.findUnique({ where: { id: orderId }, include: { customer: true } });
  if (!o) throw new Error('Pedido não encontrado.');
  if (o.status !== 'aguardando_pagamento') throw new Error('Este pedido não está aguardando pagamento.');
  if (o.paymentMethod !== 'pix') throw new Error('Este pedido não é Pix.');

  // Já existe um Pix para este pedido? Se ainda está valendo, mostra o mesmo QR Code.
  if (o.paymentRef.startsWith('pixpay:')) {
    try {
      const cur = await mp<MpPixPayment>(`/v1/payments/${encodeURIComponent(o.paymentRef.slice(7))}`);
      const d = pixOf(cur);
      const expired = cur.date_of_expiration ? new Date(cur.date_of_expiration).getTime() < Date.now() : false;
      if (cur.status === 'pending' && d && !expired && Math.round(cur.transaction_amount * 100) === o.total) return d;
    } catch (e) { console.error('[pix] reaproveitar', (e as Error).message); }
  }

  const s = await getSettings();
  const base = siteUrl();
  const [first, ...rest] = (o.customer.name || o.shipName).trim().split(/\s+/);
  const cpf = o.customer.cpf.replace(/\D/g, '');
  const hours = Math.min(Number(process.env.UNPAID_ORDER_HOURS) || 72, 24 * 30);
  const body = {
    transaction_amount: o.total / 100, // sempre o total do pedido no banco (já com cupom, desconto do Pix e frete)
    description: `Pedido ${o.code} - ${s.storeName}`.slice(0, 120),
    payment_method_id: 'pix',
    external_reference: o.code,
    date_of_expiration: new Date(Date.now() + hours * 3600_000).toISOString().replace('Z', '-00:00'),
    payer: { email: o.customer.email, first_name: first, last_name: rest.join(' ') || first, ...(cpf.length === 11 ? { identification: { type: 'CPF', number: cpf } } : {}) },
    metadata: { order_code: o.code },
    ...(base ? { notification_url: `${base}/api/mercadopago/webhook` } : {}),
  };
  // A chave de idempotência muda a cada Pix novo: duas telas abertas ao mesmo tempo não geram duas cobranças.
  let pay: MpPixPayment;
  try {
    pay = await mp<MpPixPayment>('/v1/payments', { method: 'POST', body: JSON.stringify(body), headers: { 'X-Idempotency-Key': `pix-${o.code}-${o.paymentRef || '0'}` } });
  } catch (e) {
    // Deixa o motivo no histórico do pedido (painel), para quem administra ver o que o Mercado Pago respondeu.
    const text = `Não foi possível gerar o QR Code Pix: ${(e as Error).message}`.slice(0, 480);
    if (!(await db.orderEvent.findFirst({ where: { orderId: o.id, text } }))) await db.orderEvent.create({ data: { orderId: o.id, text } });
    throw e;
  }
  const d = pixOf(pay);
  if (!d) throw new Error('O Mercado Pago não devolveu o QR Code do Pix.');
  await db.order.update({ where: { id: o.id }, data: { paymentRef: `pixpay:${pay.id}` } });
  await db.orderEvent.create({ data: { orderId: o.id, text: `QR Code Pix gerado no Mercado Pago (pagamento ${pay.id}).` } });
  return d;
}

/** Confere o pagamento Pix do pedido no Mercado Pago e libera o pedido se estiver aprovado (rede de segurança caso o aviso demore). */
export async function syncPixPayment(orderId: number): Promise<boolean> {
  const o = await db.order.findUnique({ where: { id: orderId } });
  if (!o || o.status !== 'aguardando_pagamento' || !o.paymentRef.startsWith('pixpay:')) return false;
  const p = await getPayment(o.paymentRef.slice(7));
  if (p.status !== 'approved' || p.external_reference !== o.code) return false;
  if (Math.round(p.transaction_amount * 100) !== o.total || (p.currency_id && p.currency_id !== 'BRL')) return false;
  const { markPaid } = await import('./orders');
  return markPaid(o.id, `MP:${p.id}`, 'Mercado Pago (Pix)');
}


/** Confere a assinatura do aviso (x-signature) com a "assinatura secreta" do webhook. Sem segredo salvo, devolve null (não dá para conferir). */
export async function verifySignature(headers: Headers, dataId: string): Promise<boolean | null> {
  const secret = await getSecret('MP_WEBHOOK_SECRET');
  if (!secret) return null;
  const sig = headers.get('x-signature') ?? '';
  const ts = /(?:^|,)\s*ts=([^,]+)/.exec(sig)?.[1];
  const v1 = /(?:^|,)\s*v1=([^,]+)/.exec(sig)?.[1];
  const requestId = headers.get('x-request-id') ?? '';
  if (!ts || !v1 || !dataId) return false;
  const id = /^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId;
  const expected = createHmac('sha256', secret).update(`id:${id};request-id:${requestId};ts:${ts};`).digest('hex');
  const a = Buffer.from(expected), b = Buffer.from(v1);
  return a.length === b.length && timingSafeEqual(a, b);
}
