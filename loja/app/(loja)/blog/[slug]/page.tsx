import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { getAdmin } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { getCards } from '@/lib/catalog';
import { dateBR } from '@/lib/format';
import { parseProductSlugs, postBlocks, readingMinutes } from '@/lib/post-content';
import { absolute, JsonLd } from '@/lib/seo';
import { LeadForm } from '@/components/forms';
import { PostBody } from '@/components/post-body';
import { PostCard } from '@/components/post-card';
import { ProductGrid } from '@/components/product-card';
import { responsive } from '@/lib/img';

type Props = { params: Promise<{ slug: string }> };

/** Rascunhos e agendados só aparecem para quem está logado no painel (pré-visualização). */
async function load(slug: string) {
  const p = await db.post.findUnique({ where: { slug } });
  if (!p) return null;
  const live = p.status === 'publicado' && !!p.publishedAt && p.publishedAt <= new Date();
  return live || (await getAdmin()) ? { ...p, live } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await load((await params).slug);
  if (!p) return {};
  const title = p.seoTitle || p.title, description = p.seoDescription || p.excerpt;
  return {
    title: { absolute: title.includes('Doce Hype') ? title : `${title} | Doce Hype` }, description,
    keywords: p.tags || undefined, alternates: { canonical: `/blog/${p.slug}` }, robots: p.live ? undefined : { index: false },
    openGraph: { type: 'article', title, description, url: `/blog/${p.slug}`, images: p.cover ? [p.cover] : undefined, publishedTime: p.publishedAt?.toISOString(), modifiedTime: p.updatedAt.toISOString() },
    twitter: { card: 'summary_large_image', title, description, images: p.cover ? [p.cover] : undefined },
  };
}

export default async function Page({ params }: Props) {
  const p = await load((await params).slug);
  if (!p) notFound();
  const s = await getSettings();
  const slugs = parseProductSlugs(p.productSlugs);
  const cards = slugs.length ? await getCards({ slug: { in: slugs } }) : [];
  const others = await db.post.findMany({ where: { id: { not: p.id }, status: 'publicado', publishedAt: { lte: new Date() } }, orderBy: { publishedAt: 'desc' } });
  // Mesma categoria primeiro: ajuda o leitor e a ligação interna entre os posts.
  const related = [...others.filter((o) => o.category === p.category), ...others.filter((o) => o.category !== p.category)].slice(0, 3);
  const url = absolute(`/blog/${p.slug}`);

  return (
    <div className="wrap" style={{ paddingBottom: 56 }}>
      {p.live && (<>
        <JsonLd data={{ '@context': 'https://schema.org', '@type': 'BlogPosting', headline: p.title.slice(0, 110), description: p.seoDescription || p.excerpt, image: p.cover ? [absolute(p.cover)] : undefined, datePublished: p.publishedAt, dateModified: p.updatedAt, keywords: p.tags || undefined, articleSection: p.category || undefined, inLanguage: 'pt-BR', author: { '@type': 'Organization', name: s.storeName, url: absolute('/') }, publisher: { '@type': 'Organization', name: s.storeName, logo: { '@type': 'ImageObject', url: absolute('/brand/logo.png') } }, mainEntityOfPage: url }} />
        <JsonLd data={{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [['Início', '/'], ['Blog', '/blog'], [p.title, `/blog/${p.slug}`]].map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: absolute(path) })) }} />
      </>)}
      <div className="post-column">
        {!p.live && <p className="alert">Pré-visualização: este post ainda não está público.</p>}
        <nav className="crumbs" aria-label="Você está em"><Link href="/">Início</Link><span>› <Link href="/blog">Blog</Link></span></nav>
        {p.category && <span className="pill">{p.category}</span>}
        <h1 className="post-title">{p.title}</h1>
        <p className="muted">{p.publishedAt && <time dateTime={p.publishedAt.toISOString()}>{dateBR(p.publishedAt)}</time>} · {readingMinutes(p.content)} min de leitura · por {s.storeName}</p>
        <article className="card post-article">
          {p.cover && <img className="post-cover" {...responsive(p.cover, '(max-width: 900px) 100vw, 800px', [480, 640, 800, 1024, 1280])} alt={p.title} width={1200} height={675} fetchPriority="high" />}
          <div className="pad">
            <PostBody blocks={postBlocks(p.content)} />
            {p.tags && <p className="post-tags">{p.tags.split(',').map((t) => <span key={t} className="pill">#{t.trim()}</span>)}</p>}
            <p style={{ marginTop: 18 }}><a className="btn btn-sm btn-lime" href={`https://wa.me/?text=${encodeURIComponent(`${p.title} ${url}`)}`} target="_blank" rel="noopener">Compartilhar no WhatsApp</a></p>
          </div>
        </article>
      </div>

      {cards.length > 0 && (<section style={{ marginTop: 44 }}><h2 className="title" style={{ marginBottom: 22 }}>Prove na Hype</h2><ProductGrid items={cards} s={s} /></section>)}

      <aside className="card pad post-column post-cta">
        <h2 style={{ marginBottom: 12 }}>{p.ctaTitle || 'Quer saber dos próximos doces primeiro?'}</h2>
        <LeadForm source={`blog:${p.slug}`.slice(0, 80)} button="Quero!" />
      </aside>

      {related.length > 0 && (<section style={{ marginTop: 44 }}><h2 className="title" style={{ marginBottom: 22 }}>Continue lendo</h2><div className="posts">{related.map((r) => <PostCard key={r.id} p={r} />)}</div></section>)}
    </div>
  );
}
