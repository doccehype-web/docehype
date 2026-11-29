import type { Prisma } from '@prisma/client';
import { db } from './db';

export const cardInclude = {
  images: { orderBy: { position: 'asc' as const }, take: 2 },
  variants: { where: { active: true }, orderBy: { position: 'asc' as const } },
  reviews: { where: { approved: true }, select: { rating: true } },
  categories: { select: { slug: true, name: true } },
};
type Raw = Prisma.ProductGetPayload<{ include: typeof cardInclude }>;

export type Card = {
  id: number; slug: string; name: string; brand: string; country: string; viral: boolean; image: string; image2: string;
  price: number; compareAt: number | null; stock: number; variantId: number | null; variants: number;
  rating: number; ratingCount: number; categories: { slug: string; name: string }[];
};
export function toCard(p: Raw): Card {
  const first = p.variants.find((v) => v.stock > 0) ?? p.variants[0];
  return {
    id: p.id, slug: p.slug, name: p.name, brand: p.brand, country: p.country, viral: p.viral,
    image: p.images[0]?.url ?? '/brand/logo.png', image2: p.images[1]?.url ?? '',
    price: first?.price ?? 0, compareAt: first?.compareAt ?? null,
    stock: p.variants.reduce((s, v) => s + v.stock, 0), variantId: first?.id ?? null, variants: p.variants.length,
    rating: p.reviews.length ? p.reviews.reduce((a, r) => a + r.rating, 0) / p.reviews.length : 0, ratingCount: p.reviews.length,
    categories: p.categories,
  };
}

/** Lista de cartões com os disponíveis primeiro. */
export async function getCards(where: Prisma.ProductWhereInput = {}, take?: number): Promise<Card[]> {
  const rows = await db.product.findMany({ where: { active: true, ...where }, include: cardInclude, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] });
  const cards = rows.map(toCard).sort((a, b) => Number(b.stock > 0) - Number(a.stock > 0));
  return take ? cards.slice(0, take) : cards;
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Busca sem acento: o catálogo é pequeno, então filtramos em memória. */
export async function searchCards(q: string) {
  const terms = norm(q).split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const rows = await db.product.findMany({ where: { active: true }, include: { ...cardInclude, categories: true } });
  return rows
    .filter((p) => {
      const hay = norm(`${p.name} ${p.brand} ${p.tagline} ${p.slug} ${p.categories.map((c) => c.name).join(' ')}`);
      return terms.every((t) => hay.includes(t));
    })
    .map(toCard)
    .sort((a, b) => Number(b.stock > 0) - Number(a.stock > 0));
}

export async function bestSellers(take = 8) {
  const grouped = await db.orderItem.groupBy({
    by: ['productId'], where: { productId: { not: null }, order: { paymentStatus: 'aprovado' } },
    _sum: { qty: true }, orderBy: { _sum: { qty: 'desc' } }, take,
  });
  if (!grouped.length) return [];
  const ids = grouped.map((g) => g.productId!);
  const cards = await getCards({ id: { in: ids } });
  return ids.map((id) => cards.find((c) => c.id === id)).filter((c): c is Card => !!c);
}

export const brandSlug = (b: string) => norm(b).replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export async function getBrands(min = 1) {
  const g = await db.product.groupBy({ by: ['brand'], where: { active: true, brand: { not: '' } }, _count: true });
  return g.filter((b) => b._count >= min).sort((a, b) => b._count - a._count).map((b) => ({ name: b.brand, slug: brandSlug(b.brand), count: b._count }));
}
