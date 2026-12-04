'use server';
// "Pagar agora" na página do pedido: gera uma nova cobrança no Mercado Pago (útil quando o cliente fechou a página ou o pagamento foi recusado).
import { redirect } from 'next/navigation';
import { clientIp, rateLimit } from '@/lib/auth';
import { db } from '@/lib/db';
import { createCheckout, getOrCreatePix, mpConfigured } from '@/lib/mercadopago';

export async function payNow(f: FormData) {
  const token = String(f.get('token') ?? '');
  const o = token ? await db.order.findUnique({ where: { accessToken: token } }) : null;
  if (!o) redirect('/rastreio');
  const back = (msg: string): never => redirect(`/pedido/${o.code}?t=${o.accessToken}&mp=${msg}`);
  if (o.status !== 'aguardando_pagamento' || !(await mpConfigured())) back('indisponivel');
  if (!(await rateLimit(`paynow:${await clientIp()}`, 8, 600))) back('espere');
  let url = '';
  try {
    // Pix: o QR Code aparece na própria página do pedido. Cartão: vai para a página do Mercado Pago.
    if (o.paymentMethod === 'pix') await getOrCreatePix(o.id);
    else url = (await createCheckout(o.id)).url;
  } catch (e) {
    console.error('[pagar agora]', (e as Error).message);
    back('erro');
  }
  redirect(url || `/pedido/${o.code}?t=${o.accessToken}`);
}
