import type { MetadataRoute } from 'next';
import { absolute } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
  // Ambientes que não são o domínio de produção (staging, local) não são indexados.
  const production = /^https:\/\/(www\.)?docehype\.com\.br/.test(process.env.SITE_URL ?? '');
  return production
    ? { rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/api/', '/pedido/', '/conta', '/checkout', '/carrinho'] }, sitemap: absolute('/sitemap.xml') }
    : { rules: { userAgent: '*', disallow: '/' } };
}
