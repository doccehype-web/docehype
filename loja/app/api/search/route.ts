import { searchCards } from '@/lib/catalog';
import { clientIp, rateLimit } from '@/lib/auth';

export async function GET(req: Request) {
  // A busca varre o catálogo inteiro: limite por visitante para ninguém derrubar o site com requisições em massa.
  if (!(await rateLimit(`search:${await clientIp()}`, 90, 60))) return Response.json([], { status: 429 });
  const q = (new URL(req.url).searchParams.get('q') ?? '').slice(0, 80);
  const hits = (await searchCards(q)).slice(0, 6).map((c) => ({ slug: c.slug, name: c.name, image: c.image, price: c.price }));
  return Response.json(hits);
}
