import { searchCards } from '@/lib/catalog';

export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get('q') ?? '').slice(0, 80);
  const hits = (await searchCards(q)).slice(0, 6).map((c) => ({ slug: c.slug, name: c.name, image: c.image, price: c.price }));
  return Response.json(hits);
}
