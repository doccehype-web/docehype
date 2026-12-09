import { randomBytes } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { db } from './db';
import { enqueue, queueEmail } from './jobs';
import { buildQuote, type QuoteInput } from './pricing';
import { ORDER_STATUS } from './format';
import { getSecret } from './integrations';
import { parsePicks } from './hypebox-shared';
import { fullName } from './cadastro';

export class CheckoutError extends Error {}

export async function moveStock(tx: Prisma.TransactionClient, variantId: number, delta: number, reason: string, orderId?: number, userName = '') {
  // updateMany com condição impede estoque negativo mesmo com compras simultâneas.
  const r = await tx.variant.updateMany({ where: { id: variantId, ...(delta < 0 ? { stock: { gte: -delta } } : {}) }, data: { stock: { increment: delta } } });
  if (r.count === 0) throw new CheckoutError('Estoque insuficiente para um dos itens.');
  const v = await tx.variant.findUniqueOrThrow({ where: { id: variantId } });
  await tx.stockMovement.create({ data: { variantId, delta, balance: v.stock, reason, orderId, userName } });
}

export type CheckoutData = QuoteInput & {
  customer: { name: string; email: string; phone: string; cpf: string; acceptsNews: boolean };
  address: { cep: string; street: string; number: string; complement: string; district: string; city: string; state: string };
  installments: number;
};

export async function createOrder(data: CheckoutData, loggedCustomer?: { id: number; email: string }) {
  const email = loggedCustomer?.email ?? data.customer.email.trim().toLowerCase();
  const q = await buildQuote({ ...data, email, cep: data.address.cep });
  if (!q.lines.length) throw new CheckoutError('Seu carrinho está vazio.');
  if (q.warnings.length) throw new CheckoutError(q.warnings.join(' ') + ' Revise o carrinho.');
  if (data.coupon && q.couponError) throw new CheckoutError(q.couponError);
  if (!q.shippingId) throw new CheckoutError('Escolha uma forma de envio.');
  const installments = data.method === 'cartao' ? Math.max(1, Math.min(Math.floor(data.installments) || 1, q.installments.length)) : 1;

  const order = await db.$transaction(async (tx) => {
    let customer = await tx.customer.findUnique({ where: { email } });
    if (!customer) {
      customer = await tx.customer.create({ data: { name: data.customer.name, email, phone: data.customer.phone, cpf: data.customer.cpf, acceptsNews: data.customer.acceptsNews, consentAt: new Date() } });
    } else if (loggedCustomer) {
      // Só o próprio cliente logado altera o cadastro (quem apenas sabe o e-mail não sobrescreve dados).
      await tx.customer.update({ where: { id: customer.id }, data: { name: data.customer.name, phone: data.customer.phone, cpf: data.customer.cpf } });
    } else {
      // Compra sem login com e-mail já conhecido: completa só o que está EM BRANCO. Sem isto o CPF digitado
      // se perdia e o pedido chegava ao Bling sem documento para a nota.
      const fill = { ...(!customer.cpf ? { cpf: data.customer.cpf } : {}), ...(!customer.phone ? { phone: data.customer.phone } : {}), ...(!fullName(customer.name) ? { name: data.customer.name } : {}) };
      if (Object.keys(fill).length) await tx.customer.update({ where: { id: customer.id }, data: fill });
    }
    const o = await tx.order.create({
      data: {
        code: 'DH' + Date.now().toString(36).toUpperCase().slice(-5) + randomBytes(2).toString('hex').toUpperCase(),
        accessToken: randomBytes(24).toString('hex'),
        customerId: customer.id, paymentMethod: data.method!, installments,
        subtotal: q.subtotal, discount: q.discount, pixDiscount: q.pixDiscount, shipping: q.shipping, total: q.total,
        couponCode: q.couponCode, shippingMethod: q.shippingMethod, shippingDays: q.shippingDays,
        shipName: data.customer.name, ...data.address,
        items: { create: q.lines.map((l) => ({ variantId: l.variantId, productId: l.productId, name: l.name, image: l.image, price: l.price, qty: l.qty })) },
        events: { create: { text: 'Pedido criado.' } },
      },
    });
    // Hype Box: prende o questionário de cada box ao pedido (some se já tiver sido usado em outro).
    const boxTokens = q.lines.flatMap((l) => l.boxTokens);
    if (boxTokens.length) {
      const r = await tx.boxResponse.updateMany({ where: { token: { in: boxTokens }, orderId: null }, data: { orderId: o.id, status: 'em_pedido' } });
      if (r.count !== boxTokens.length) throw new CheckoutError('O questionário de uma Hype Box já foi usado em outro pedido. Monte a box de novo.');
    }
    for (const l of q.lines) await moveStock(tx, l.variantId, -l.qty, `Venda ${o.code}`, o.id);
    // Hype Box Plus/Ultra: os produtos que o cliente escolheu saem do estoque junto com a venda.
    if (boxTokens.length) {
      for (const b of await tx.boxResponse.findMany({ where: { token: { in: boxTokens } }, select: { picks: true } })) {
        for (const it of parsePicks(b.picks)?.items ?? []) {
          try { await moveStock(tx, it.v, -1, `Hype Box (escolha do cliente) ${o.code}`, o.id); }
          catch (e) { if (e instanceof CheckoutError) throw new CheckoutError(`Um dos produtos que você escolheu para a Hype Box (${it.name}) acabou de esgotar. Monte a box de novo e escolha outro.`); throw e; }
        }
      }
    }
    if (q.couponCode) {
      const c = await tx.coupon.findUniqueOrThrow({ where: { code: q.couponCode } });
      const r = await tx.coupon.updateMany({ where: { id: c.id, ...(c.maxUses != null ? { uses: { lt: c.maxUses } } : {}) }, data: { uses: { increment: 1 } } });
      if (!r.count) throw new CheckoutError('Cupom esgotado.');
    }
    if (data.customer.acceptsNews) await tx.lead.upsert({ where: { email }, create: { email, name: data.customer.name, source: 'checkout' }, update: {} });
    return o;
  }, { timeout: 20000 });
  await queueEmail(email, `Recebemos seu pedido ${order.code}`, order.code);
  return order;
}

/** Idempotente: o webhook do Mercado Pago pode chegar mais de uma vez. */
export async function markPaid(orderId: number, ref: string, by: string) {
  // Status e histórico juntos: se um falhar, o outro é desfeito (nada de pedido pago sem registro).
  const paid = await db.$transaction(async (tx) => {
    const r = await tx.order.updateMany({
      where: { id: orderId, status: 'aguardando_pagamento' },
      data: { status: 'pago', paymentStatus: 'aprovado', paidAt: new Date(), paymentRef: ref, nfeStatus: 'aguardando_integracao' },
    });
    if (!r.count) return false;
    await tx.orderEvent.create({ data: { orderId, text: `Pagamento aprovado (${by}).` } });
    return true;
  });
  if (!paid) return false;
  const o = await db.order.findUniqueOrThrow({ where: { id: orderId }, include: { customer: true } });
  await enqueue('nfe', { orderId });
  void import('./sale-notice').then((m) => m.notifySale(orderId)).catch((e) => console.error('[aviso de venda]', e));
  // Modo automático do Bling (Integrações): manda o pedido pago sem travar quem chamou.
  void import('./bling-sync').then((m) => m.autoSend(orderId)).catch((e) => console.error('[bling]', e));
  await queueEmail(o.customer.email, `Pagamento aprovado: pedido ${o.code}`, o.code);
  return true;
}

export async function setOrderStatus(orderId: number, status: string, by: string) {
  if (!(status in ORDER_STATUS)) throw new CheckoutError('Status inválido.');
  const o = await db.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true, customer: true, boxResponses: { select: { picks: true } } } });
  if (o.status === status) return;
  if (o.status === 'cancelado') throw new CheckoutError('Pedido cancelado não pode ser reaberto.');
  if (status === 'pago' && o.status === 'aguardando_pagamento') { await markPaid(orderId, 'manual', by); return; }
  if (status === 'aguardando_pagamento') throw new CheckoutError('Não é possível voltar para "aguardando pagamento".');
  if (status !== 'cancelado' && o.paymentStatus !== 'aprovado') throw new CheckoutError('O pedido ainda não foi pago.');
  await db.$transaction(async (tx) => {
    const r = await tx.order.updateMany({ where: { id: orderId, status: o.status }, data: { status, ...(status === 'cancelado' && o.paymentStatus === 'aprovado' ? { paymentStatus: 'estornado' } : {}) } });
    if (!r.count) return;
    if (status === 'cancelado') {
      for (const i of o.items) if (i.variantId && (await tx.variant.findUnique({ where: { id: i.variantId } }))) await moveStock(tx, i.variantId, i.qty, `Cancelamento ${o.code}`, o.id, by);
      // Produtos que o cliente tinha escolhido para a Hype Box voltam ao estoque.
      for (const b of o.boxResponses) for (const it of parsePicks(b.picks)?.items ?? []) if (await tx.variant.findUnique({ where: { id: it.v } })) await moveStock(tx, it.v, 1, `Cancelamento ${o.code} (escolha da Hype Box)`, o.id, by);
      if (o.couponCode) await tx.coupon.updateMany({ where: { code: o.couponCode, uses: { gt: 0 } }, data: { uses: { decrement: 1 } } });
      // Trilha fiscal: venda cancelada não pode continuar na fila de emissão.
      if (o.nfeStatus === 'emitida') {
        await tx.orderEvent.create({ data: { orderId, text: `ATENÇÃO: a NF-e ${o.nfeNumber} já foi emitida e precisa ser cancelada no Bling/SEFAZ (${by}).` } });
      } else {
        await tx.order.update({ where: { id: orderId }, data: { nfeStatus: 'nao_emitida', nfeError: '' } });
        await tx.job.updateMany({ where: { type: 'nfe', payload: JSON.stringify({ orderId }), status: { not: 'concluido' } }, data: { status: 'cancelado' } });
      }
    }
    await tx.orderEvent.create({ data: { orderId, text: `Status: ${ORDER_STATUS[status]} (${by}).` } });
  });
  await queueEmail(o.customer.email, `Pedido ${o.code}: ${ORDER_STATUS[status]}`, o.code);
}

/** Pagamento simulado: só no ambiente local ou numa demonstração marcada com DEMO_MODE=1.
 *  Nunca no domínio oficial e nunca com o Mercado Pago configurado. */
export const simulationAllowed = async () => {
  const site = process.env.SITE_URL ?? '';
  // A chave do Mercado Pago pode estar no painel (Integrações) ou no ambiente do servidor.
  if (await getSecret('MP_ACCESS_TOKEN') || /\/\/(www\.)?docehype\.com\.br/.test(site)) return false;
  return process.env.DEMO_MODE === '1' || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(site);
};
