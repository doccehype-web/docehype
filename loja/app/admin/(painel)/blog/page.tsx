import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { dateTimeBR } from '@/lib/format';
import { Table } from '@/components/admin/ui';

export const metadata = { title: 'Blog' };

export default async function Page() {
  await requireAdmin();
  const posts = await db.post.findMany({ orderBy: { createdAt: 'desc' } });
  return (
    <>
      <h1>Blog</h1>
      <div className="toolbar"><Link href="/admin/blog/novo" className="btn btn-sm btn-red">+ Novo post</Link></div>
      <div className="card">
        <Table head={['Título', 'Categoria', 'Situação', 'Publicação']} empty={!posts.length}>
          {posts.map((p) => {
            const state = p.status === 'rascunho' ? 'rascunho' : p.publishedAt && p.publishedAt > new Date() ? 'agendado' : 'publicado';
            return <tr key={p.id}><td><Link href={`/admin/blog/${p.id}`}>{p.title}</Link></td><td>{p.category || '—'}</td><td><span className={`pill pill-${state}`}>{state}</span></td><td>{p.publishedAt ? dateTimeBR(p.publishedAt) : '—'}</td></tr>;
          })}
        </Table>
      </div>
    </>
  );
}
