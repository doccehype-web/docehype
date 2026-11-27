import { ArrowLeft, ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { savePage } from '@/app/actions/admin';
import { MarkdownEditor } from '@/components/admin/md-editor';
import { Input } from '@/components/admin/ui';

export const metadata = { title: 'Editar página' };

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  await requireAdmin();
  const p = await db.page.findUnique({ where: { slug: (await params).slug } });
  if (!p) notFound();
  return (
    <>
      <p><Link href="/admin/conteudo"><ArrowLeft className="ic" aria-hidden /> Conteúdo</Link> · <a href={p.slug === 'sobre' ? '/sobre' : `/politicas/${p.slug}`} target="_blank">ver na loja <ExternalLink className="ic" aria-hidden /></a></p>
      <h1>{p.title}</h1>
      <form action={savePage} className="card pad" key={p.updatedAt.toISOString()}>
        <input type="hidden" name="slug" value={p.slug} />
        <Input name="title" label="Título" defaultValue={p.title} required />
        <MarkdownEditor name="content" label="Conteúdo" defaultValue={p.content} rows={26} />
        <button className="btn btn-red">Salvar página</button>
      </form>
    </>
  );
}
