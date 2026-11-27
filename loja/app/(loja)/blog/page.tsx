import type { Metadata } from 'next';
import { db } from '@/lib/db';
import { absolute, JsonLd } from '@/lib/seo';
import { PostCard } from '@/components/post-card';
import { Empty } from '@/components/product-card';

export const metadata: Metadata = {
  title: 'Blog: doces importados, energéticos e virais',
  description: 'Guias e curiosidades sobre Monster importado, Fanta de outros países, Pop-Tarts, doces coreanos e os virais da internet.',
  alternates: { canonical: '/blog' },
};

export default async function Page() {
  const posts = await db.post.findMany({ where: { status: 'publicado', publishedAt: { lte: new Date() } }, orderBy: { publishedAt: 'desc' } });
  const [first, ...rest] = posts;
  return (
    <>
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'Blog', name: 'Blog da Hype', url: absolute('/blog'), blogPost: posts.slice(0, 20).map((p) => ({ '@type': 'BlogPosting', headline: p.title, url: absolute(`/blog/${p.slug}`), datePublished: p.publishedAt })) }} />
      <div className="page-hero band band-caramel sunrays"><div className="wrap"><span className="kicker">papo de quem ama doce</span><h1 className="title">Blog da Hype</h1></div></div>
      <div className="checker" />
      <div className="wrap section">
        {!first ? <Empty title="Os primeiros posts estão no forno">Volte em breve!</Empty> : (<>
          <PostCard p={first} featured />
          <div className="posts" style={{ marginTop: 28 }}>{rest.map((p) => <PostCard key={p.id} p={p} />)}</div>
        </>)}
      </div>
    </>
  );
}
