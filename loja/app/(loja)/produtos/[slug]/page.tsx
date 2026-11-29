import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { db } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { brandSlug, getCards } from '@/lib/catalog';
import { plainText, renderMarkdown } from '@/lib/markdown';
import { absolute, JsonLd } from '@/lib/seo';
import { BuyBox, Gallery } from '@/components/buy-box';
import { CepCalculator } from '@/components/cep';
import { ReviewForm } from '@/components/review-form';
import { Stars } from '@/components/stars';
import { responsive } from '@/lib/img';
import { dateBR } from '@/lib/format';
import { ProductGrid } from '@/components/product-card';
import { PostCard } from '@/components/post-card';
import { TrackOnce } from '@/components/tracking';
import { Flag } from '@/components/flag';
import { countryName } from '@/lib/countries';

type Props = { params: Promise<{ slug: string }> };
const load = cache((slug: string) => db.product.findFirst({
  where: { slug, active: true },
  include: {
    images: { orderBy: { position: 'asc' } }, variants: { where: { active: true }, orderBy: { position: 'asc' } },
    categories: true, reviews: { where: { approved: true }, orderBy: { createdAt: 'desc' } },
  },
}));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await load((await params).slug);
  if (!p) return {};
  const description = p.seoDescription || plainText(p.description).slice(0, 160);
  return {
    title: { absolute: p.seoTitle || `${p.name} | Doce Hype` }, description, alternates: { canonical: `/produtos/${p.slug}` },
    openGraph: { title: p.name, description, images: p.images.slice(0, 1).map((i) => i.url) },
  };
}

export default async function ProductPage({ params }: Props) {
  const p = await load((await params).slug);
  if (!p) notFound();
  const s = await getSettings();
  const catIds = p.categories.map((c) => c.id);
  const related = (await getCards({ id: { not: p.id }, OR: [...(p.brand ? [{ brand: p.brand }] : []), { categories: { some: { id: { in: catIds } } } }] })).slice(0, 4);
  const cat = p.categories.find((c) => c.slug !== 'virais-da-internet') ?? p.categories[0];
  const avg = p.reviews.length ? p.reviews.reduce((a, r) => a + r.rating, 0) / p.reviews.length : 0;
  const url = absolute(`/produtos/${p.slug}`);
  const posts = (await db.post.findMany({ where: { status: 'publicado', publishedAt: { lte: new Date() }, productSlugs: { contains: p.slug } }, orderBy: { publishedAt: 'desc' } }))
    .filter((post) => post.productSlugs.split(', ').includes(p.slug)).slice(0, 3);

  const offers = p.variants.map((v) => ({
    '@type': 'Offer', url, sku: v.sku || String(v.id), priceCurrency: 'BRL', price: (v.price / 100).toFixed(2),
    availability: `https://schema.org/${v.stock > 0 ? 'InStock' : 'OutOfStock'}`, itemCondition: 'https://schema.org/NewCondition',
    seller: { '@type': 'Organization', name: s.storeName },
    hasMerchantReturnPolicy: { '@type': 'MerchantReturnPolicy', applicableCountry: 'BR', returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow', merchantReturnDays: 7, merchantReturnLink: absolute('/politicas/trocas-e-devolucoes') },
  }));
  const gtin = p.variants.find((v) => /^\d{8}$|^\d{12,14}$/.test(v.gtin))?.gtin;
  const ld = {
    '@context': 'https://schema.org', '@type': 'Product', name: p.name, description: plainText(p.description).slice(0, 4900),
    image: p.images.map((i) => absolute(i.url)), sku: p.variants[0]?.sku || String(p.id), ...(gtin ? { gtin } : {}),
    ...(p.brand ? { brand: { '@type': 'Brand', name: p.brand } } : {}),
    offers: offers.length === 1 ? offers[0] : offers,
    ...(p.reviews.length ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: avg.toFixed(1), reviewCount: p.reviews.length }, review: p.reviews.slice(0, 5).map((r) => ({ '@type': 'Review', author: { '@type': 'Person', name: r.name }, reviewRating: { '@type': 'Rating', ratingValue: r.rating }, reviewBody: r.text })) } : {}),
  };
  const crumbs = [['Início', '/'], ...(cat ? [[cat.name, `/categoria/${cat.slug}`]] : []), [p.name, `/produtos/${p.slug}`]];

  return (
    <div className="wrap">
      <JsonLd data={ld} />
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: crumbs.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: absolute(path) })) }} />
      <TrackOnce event="view_item" data={{ value: p.variants[0]?.price, items: p.variants.slice(0, 1).map((v) => ({ id: v.id, name: p.name, price: v.price })) }} />
      <nav className="crumbs" aria-label="Você está em">
        {crumbs.map(([n, h], i) => <span key={h}>{i > 0 && '› '}<Link href={h}>{n}</Link></span>)}
      </nav>
      <div className="pdp">
        <Gallery key={p.id} images={p.images.map((i) => ({ url: i.url, alt: i.alt }))} name={p.name} />
        <div>
          {p.brand && <Link className="pill" href={`/marcas/${brandSlug(p.brand)}`}>{p.brand}</Link>}
          {countryName(p.country) && <span className="pill" style={{ marginLeft: 6 }}><Flag code={p.country} height={14} /> {countryName(p.country)}</span>}
          <h1 style={{ marginTop: 8 }}>{p.name}</h1>
          {p.reviews.length > 0 && <p><Stars value={avg} /> <a href="#avaliacoes">{avg.toFixed(1).replace('.', ',')} · {p.reviews.length} {p.reviews.length === 1 ? 'avaliação' : 'avaliações'}</a></p>}
          {p.tagline && <p className="tagline">{p.tagline}</p>}
          <div className="card pad">
            <BuyBox key={p.id} productName={p.name} productUrl={url} variants={p.variants.map((v) => ({ id: v.id, name: v.name, price: v.price, compareAt: v.compareAt, stock: v.stock }))}
              rules={{ pixPercent: s.pixPercent, pixMin: s.pixMin, installmentsFree: s.installmentsFree, installmentsMax: s.installmentsMax, installmentMin: s.installmentMin, whatsapp: s.whatsapp }} />
          </div>
          {p.variants[0] && <div className="card pad" style={{ marginTop: 20 }}><CepCalculator variantId={p.variants[0].id} /></div>}
          <p style={{ marginTop: 16, fontWeight: 700, fontSize: '.9rem' }}>🔒 Compra segura · ↩️ <Link href="/politicas/trocas-e-devolucoes">7 dias para arrependimento</Link> · 💬 <Link href="/contato">Atendimento</Link></p>
        </div>
      </div>

      <section className="card pad" style={{ marginBottom: 36 }}>
        <h2 className="title" style={{ marginBottom: 12 }}>Sobre esse doce</h2>
        {countryName(p.country) && <p className="origin"><Flag code={p.country} height={22} /> <strong>Origem:</strong> {countryName(p.country)}</p>}
        <div className="prose" dangerouslySetInnerHTML={{ __html: renderMarkdown(p.description) }} />
      </section>

      <section id="avaliacoes" style={{ marginBottom: 40 }}>
        <h2 style={{ fontSize: '1.8rem', marginBottom: 14 }}>Avaliações</h2>
        {p.reviews.length === 0 ? <p style={{ marginBottom: 14 }}>Ainda sem avaliações. Provou? Conta pra gente!</p> : (
          <div className="rev-sum card pad">
            <div className="rev-big"><strong>{avg.toFixed(1).replace('.', ',')}</strong><Stars value={avg} size="1.5rem" /><small>{p.reviews.length} {p.reviews.length === 1 ? 'avaliação' : 'avaliações'}</small></div>
            <div className="rev-bars" aria-hidden>
              {[5, 4, 3, 2, 1].map((n) => { const c = p.reviews.filter((r) => r.rating === n).length; return <div key={n}><span>{n}★</span><i><b style={{ width: `${(c / p.reviews.length) * 100}%` }} /></i><span>{c}</span></div>; })}
            </div>
          </div>
        )}
        {p.reviews.slice(0, 20).map((r) => {
          const photos = r.photos.split('\n').filter(Boolean);
          return (
            <article key={r.id} className="card pad rev">
              <div className="rev-head"><Stars value={r.rating} /> <strong>{r.name}</strong>{r.verified && <span className="pill pill-ok">✔ Compra verificada</span>}<small className="muted">{dateBR(r.createdAt)}</small></div>
              <p>{r.text}</p>
              {photos.length > 0 && <div className="rev-photos">{photos.map((u) => <a key={u} href={u} target="_blank" rel="noopener" aria-label={`Abrir foto enviada por ${r.name}`}><img {...responsive(u, '96px', [160, 240])} alt={`Foto enviada por ${r.name}`} loading="lazy" /></a>)}</div>}
            </article>
          );
        })}
        <ReviewForm productId={p.id} />
      </section>

      {posts.length > 0 && (
        <section style={{ marginBottom: 44 }}>
          <h2 style={{ fontSize: '1.8rem', marginBottom: 16 }}>Leia no Blog da Hype</h2>
          <div className="posts">{posts.map((post) => <PostCard key={post.id} p={post} />)}</div>
        </section>
      )}

      {related.length > 0 && (<section style={{ marginBottom: 56 }}><h2 className="title" style={{ marginBottom: 20 }}>Você também vai curtir</h2><ProductGrid items={related} s={s} /></section>)}
    </div>
  );
}
