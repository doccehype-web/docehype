import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { renderMarkdown } from '@/lib/markdown';
import { dateBR } from '@/lib/format';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const slug = (await params).slug;
  const p = await db.page.findUnique({ where: { slug } });
  return p ? { title: p.title, alternates: { canonical: `/politicas/${slug}` } } : {};
}

export default async function Page({ params }: Props) {
  const p = await db.page.findUnique({ where: { slug: (await params).slug } });
  if (!p) notFound();
  return (
    <div className="wrap section" style={{ maxWidth: 860 }}>
      <h1 className="title" style={{ marginBottom: 26 }}>{p.title}</h1>
      <article className="card pad">
        <div className="prose" dangerouslySetInnerHTML={{ __html: renderMarkdown(p.content) }} />
        <p className="muted" style={{ marginTop: 24, fontSize: '.84rem' }}>Atualizado em {dateBR(p.updatedAt)}.</p>
      </article>
    </div>
  );
}
