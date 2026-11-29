// Aviso do Mercado Pago: "o pagamento X mudou". Nunca confiamos no que vem no aviso: conferimos a assinatura (se houver
// segredo salvo) e perguntamos o pagamento ao Mercado Pago com a nossa chave. Só então o pedido muda.
import { db } from '@/lib/db';
import { getPayment, verifySignature } from '@/lib/mercadopago';
import { markPaid } from '@/lib/orders';

export const dynamic = 'force-dynamic';
const ok = (body: Record<string, unknown> = {}) => Response.json({ ok: true, ...body });

async function note(orderId: number, text: string) {
  if (!(await db.orderEvent.findFirst({ where: { orderId, text } }))) await db.orderEvent.create({ data: { orderId, text } });
}

export async function POST(req: Request) {
  const url = new URL(req.url);
  const body = (await req.json().catch(() => ({}))) as { type?: string; topic?: string; data?: { id?: string | number } };
  const kind = body.type ?? body.topic ?? url.searchParams.get('type') ?? url.searchParams.get('topic') ?? '';
  const dataId = String(url.searchParams.get('data.id') ?? body.data?.id ?? url.searchParams.get('id') ?? '');
  if (kind !== 'payment' || !dataId) return ok({ ignored: true }); // outros tipos de aviso não interessam

  const valid = await verifySignature(req.headers, String(url.searchParams.get('data.id') ?? body.data?.id ?? ''));
  if (valid === false) return new Response('Assinatura inválida', { status: 401 });

  try {
    const p = await getPayment(dataId);
    const order = p.external_reference ? await db.order.findUnique({ where: { code: p.external_reference } }) : null;
    if (!order) return ok({ ignored: true });

    if (p.status === 'approved') {
      // Confere o valor: um pagamento menor que o pedido nunca libera o pedido sozinho.
      if (Math.round(p.transaction_amount * 100) !== order.total || (p.currency_id && p.currency_id !== 'BRL')) {
        await note(order.id, `ATENÇÃO: pagamento ${p.id} aprovado no Mercado Pago com valor diferente do pedido (R$ ${p.transaction_amount}). Confira antes de liberar.`);
        return ok({ held: true });
      }
      await markPaid(order.id, `MP:${p.id}`, 'Mercado Pago');
      return ok({ paid: true });
    }
    if (p.status === 'rejected' || p.status === 'cancelled') {
      await db.order.updateMany({ where: { id: order.id, status: 'aguardando_pagamento' }, data: { paymentStatus: 'recusado' } });
      await note(order.id, `Pagamento ${p.id} ${p.status === 'rejected' ? 'recusado' : 'cancelado'} no Mercado Pago${p.status_detail ? ` (${p.status_detail})` : ''}. O cliente pode tentar de novo pelo link do pedido.`);
      return ok({ status: p.status });
    }
    if (p.status === 'refunded' || p.status === 'charged_back') {
      await db.order.update({ where: { id: order.id }, data: { paymentStatus: 'estornado' } });
      await note(order.id, `Pagamento ${p.id} ${p.status === 'refunded' ? 'estornado' : 'contestado (chargeback)'} no Mercado Pago. Veja o pedido e a NF-e.`);
      return ok({ status: p.status });
    }
    return ok({ status: p.status }); // pending, in_process...: ainda aguardando
  } catch (e) {
    console.error('[mercadopago] webhook', (e as Error).message);
    return new Response('Erro ao consultar o pagamento', { status: 500 }); // o Mercado Pago tenta de novo
  }
}

// Alguns testes do painel do Mercado Pago chamam por GET: responde que está no ar.
export async function GET() {
  return ok({ service: 'mercadopago-webhook' });
}
