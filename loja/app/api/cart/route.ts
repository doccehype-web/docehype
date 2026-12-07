// Salva o carrinho (para a recuperação) e devolve os itens quando o cliente volta pelo link do lembrete.
import { clientIp, getCustomer, rateLimit } from '@/lib/auth';
import { db } from '@/lib/db';
import { parseLines, syncCart, validToken } from '@/lib/carts';

export async function POST(req: Request) {
  // Exigir JSON obriga preflight em chamadas de outros sites (proteção CSRF).
  if (!req.headers.get('content-type')?.includes('application/json')) return new Response(null, { status: 415 });
  if (!(await rateLimit(`cart:${await clientIp()}`, 120, 600))) return new Response(null, { status: 429 });
  const b = await req.json().catch(() => null);
  if (!b || !validToken(b.token)) return new Response(null, { status: 400 });
  try {
    await syncCart(b, await getCustomer());
  } catch (e) {
    console.error('[cart]', (e as Error).message);
  }
  return new Response(null, { status: 204 });
}

export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get('token');
  if (!(await rateLimit(`cartget:${await clientIp()}`, 30, 600))) return Response.json({ items: [] }, { status: 429 });
  if (!validToken(token)) return Response.json({ items: [] }, { status: 400 });
  const c = await db.savedCart.findUnique({ where: { token } });
  // Só os itens: nada de nome ou e-mail para quem tiver o link.
  return Response.json({ items: c && !c.orderCode ? parseLines(c.items) : [] });
}
