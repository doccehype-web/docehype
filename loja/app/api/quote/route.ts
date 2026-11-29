import { buildQuote } from '@/lib/pricing';
import { clientIp, rateLimit } from '@/lib/auth';
import { expireUnpaidOrders } from '@/lib/expiry';
import { retryEmails } from '@/lib/order-email';

export async function POST(req: Request) {
  // Limite generoso: serve para frear tentativa de adivinhação de cupons.
  if (!(await rateLimit(`quote:${await clientIp()}`, 240, 600))) return Response.json({ error: 'Muitas consultas. Aguarde.' }, { status: 429 });
  const body = await req.json().catch(() => null);
  if (!body) return Response.json({ error: 'Requisição inválida.' }, { status: 400 });
  await expireUnpaidOrders(); // devolve ao estoque o que está preso em pedido não pago
  void retryEmails(); // reenvia e-mails que ficaram na fila
  void import('@/lib/bling-sync').then((m) => m.maybeSync()); // atualiza NF-e e rastreio vindos do Bling (no máx. a cada 5 min)
  // O e-mail não é aceito aqui para a cotação não revelar quem já é cliente.
  return Response.json(await buildQuote({ items: body.items, coupon: body.coupon, cep: String(body.cep ?? ''), shippingId: body.shippingId, method: body.method }));
}
