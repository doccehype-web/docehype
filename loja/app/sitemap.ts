import type { MetadataRoute } from 'next';
import { db } from '@/lib/db';
import { getBrands } from '@/lib/catalog';
import { absolute } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, cats, pages, posts, brands, movies] = await Promise.all([
    db.product.findMany({ where: { active: true }, select: { slug: true, updatedAt: true } }),
    db.category.findMany(), db.page.findMany(), db.post.findMany({ where: { status: 'publicado', publishedAt: { lte: new Date() } } }), getBrands(),
    db.movie.findMany({ where: { active: true }, select: { slug: true, updatedAt: true } }),
  ]);
  return [
    ...['/', '/produtos', '/hype-box', '/marcas', '/blog', '/contato', '/sobre', '/rastreio'].map((p) => ({ url: absolute(p) })),
    ...(movies.length ? [{ url: absolute('/cinema') }, ...movies.map((m) => ({ url: absolute(`/cinema/${m.slug}`), lastModified: m.updatedAt }))] : []),
    ...products.map((p) => ({ url: absolute(`/produtos/${p.slug}`), lastModified: p.updatedAt })),
    ...cats.map((c) => ({ url: absolute(`/categoria/${c.slug}`) })),
    ...brands.map((b) => ({ url: absolute(`/marcas/${b.slug}`) })),
    ...pages.filter((p) => p.slug !== 'sobre').map((p) => ({ url: absolute(`/politicas/${p.slug}`), lastModified: p.updatedAt })),
    ...posts.map((p) => ({ url: absolute(`/blog/${p.slug}`), lastModified: p.updatedAt })),
  ];
}
