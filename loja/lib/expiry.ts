// Pedidos do SITE que ninguém pagou seguram estoque. Depois do prazo eles são cancelados
// (o estoque e o cupom voltam). Não há cron: roda de carona nas consultas do carrinho,
// no máximo uma vez a cada 5 minutos por processo.
// UNPAID_ORDER_HOURS: prazo em horas (padrão 72). 0 desliga.
// Pedidos do PDV não expiram: quem lança sabe se o dinheiro entrou.
import { db } from './db';
import { setOrderStatus } from './orders';

let lastRun = 0;

export async function expireUnpaidOrders() {
  const hours = Number(process.env.UNPAID_ORDER_HOURS ?? 72);
  if (!(hours > 0) || Date.now() - lastRun < 5 * 60_000) return 0;
  lastRun = Date.now();
  try {
    const old = await db.order.findMany({
      where: { channel: 'site', status: 'aguardando_pagamento', createdAt: { lt: new Date(Date.now() - hours * 3600_000) } },
      select: { id: true }, take: 50,
    });
    for (const o of old) await setOrderStatus(o.id, 'cancelado', `sistema: sem pagamento em ${hours}h`);
    return old.length;
  } catch (e) {
    console.error('[expiry]', e);
    return 0;
  }
}
