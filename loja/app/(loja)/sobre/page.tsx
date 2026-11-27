import type { Metadata } from 'next';
import Link from 'next/link';
import { db } from '@/lib/db';
import { renderMarkdown } from '@/lib/markdown';

export const metadata: Metadata = { title: 'Nossa história', alternates: { canonical: '/sobre' } };

export default async function Page() {
  const page = await db.page.findUnique({ where: { slug: 'sobre' } });
  return (
    <>
      <div className="page-hero band band-caramel sunrays"><div className="wrap"><span className="kicker">prazer, somos a</span><h1 className="title">{page?.title ?? 'Nossa História'}</h1></div></div>
      <div className="checker" />
      <div className="wrap section story" style={{ alignItems: 'start' }}>
        <img className="story-logo" src="/brand/logo.png" alt="Doce Hype e seu mascote" width={335} height={217} />
        <div className="card pad"><div className="prose" dangerouslySetInnerHTML={{ __html: renderMarkdown(page?.content ?? '') }} /><p style={{ marginTop: 22 }}><Link className="btn btn-red" href="/produtos">Provar os doces</Link></p></div>
      </div>
    </>
  );
}
