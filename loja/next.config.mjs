import path from 'node:path';
import { fileURLToPath } from 'node:url';

const map = {
  'virais-da-internet': 'virais-da-internet', chocolate: 'chocolates', doces: 'doces', balas: 'doces',
  biscoitos: 'biscoitos', snack: 'snacks', bebidas: 'bebidas', orientais: 'orientais',
  'bebidas/refrigerantes': 'refrigerantes', 'bebidas/monster1': 'energeticos', monster: 'energeticos', 'monster/zero-acucar1': 'energeticos',
};

/** @type {import('next').NextConfig} */
export default {
  poweredByHeader: false,
  serverExternalPackages: ['geoip-lite'], // lê a base de localização por IP da própria pasta do pacote
  outputFileTracingRoot: path.dirname(fileURLToPath(import.meta.url)),
  experimental: { serverActions: { bodySizeLimit: '12mb' } },
  // Na Vercel o disco é somente leitura: /media aponta direto para os arquivos publicados.
  async rewrites() {
    return { beforeFiles: process.env.VERCEL ? [{ source: '/media/:path*', destination: '/uploads/:path*' }] : [], afterFiles: [], fallback: [] };
  },
  // Mantém os endereços antigos da Nuvemshop funcionando (preserva SEO na migração).
  async redirects() {
    return [
      ...Object.entries(map).map(([from, to]) => ({ source: `/${from}`, destination: `/categoria/${to}`, permanent: true })),
      { source: '/categoria/hype-box', destination: '/hype-box', permanent: true },
      { source: '/quemsomos', destination: '/sobre', permanent: true },
      { source: '/search', destination: '/busca', permanent: true },
      { source: '/trocas-e-devolucoes', destination: '/politicas/trocas-e-devolucoes', permanent: true },
      { source: '/politica-de-privacidade', destination: '/politicas/politica-de-privacidade', permanent: true },
      { source: '/account/:path*', destination: '/conta', permanent: true },
    ];
  },
  // Uploads feitos com o servidor já no ar também precisam ser servidos (o `next start`
  // não enxerga arquivos novos em /public), por isso /media passa por uma rota própria.
  async headers() {
    // Logo, mascote e bandeiras não mudam: o navegador guarda por 30 dias (em vez de reconferir a cada visita).
    const staticCache = { key: 'Cache-Control', value: 'public, max-age=2592000, stale-while-revalidate=86400' };
    return [{ source: '/brand/:path*', headers: [staticCache] }, { source: '/flags/:path*', headers: [staticCache] }, { source: '/:path*', headers: [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
      // CSP enxuta: bloqueia plugins, <base> forjado, formulários para fora e embutir a loja em outros sites.
      // (Uma política de scripts completa exigiria nonces por causa do GTM/Pixel; fica para depois.)
      { key: 'Content-Security-Policy', value: "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'" },
      // HSTS só quando o site está em HTTPS (nunca em localhost).
      ...((process.env.SITE_URL ?? '').startsWith('https://') ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }] : []),
    ] }];
  },
};
