import { ArrowLeft, ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { deletePost, savePost } from '@/app/actions/admin';
import { ConfirmButton } from '@/components/admin/nav';
import { MarkdownEditor } from '@/components/admin/md-editor';
import { Input, toLocalInput } from '@/components/admin/ui';

export const metadata = { title: 'Post' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const p = id === 'novo' ? null : await db.post.findUnique({ where: { id: Number(id) || 0 } });
  if (id !== 'novo' && !p) notFound();
  return (
    <>
      <p><Link href="/admin/blog"><ArrowLeft className="ic" aria-hidden /> Blog</Link>{p && <> · <a href={`/blog/${p.slug}`} target="_blank">pré-visualizar <ExternalLink className="ic" aria-hidden /></a></>}</p>
      <h1>{p?.title ?? 'Novo post'}</h1>
      <form action={savePost} className="card pad" key={p?.updatedAt.toISOString()}>
        <input type="hidden" name="id" value={p?.id ?? 0} />
        <Input name="title" label="Título" defaultValue={p?.title} required />
        <Input name="excerpt" label="Resumo (aparece na listagem)" defaultValue={p?.excerpt} maxLength={300} />
        <MarkdownEditor name="content" label="Texto" defaultValue={p?.content} rows={18} media />
        <div className="grid-2">
          <Input name="coverFile" label={p?.cover ? 'Trocar imagem de capa' : 'Imagem de capa'} type="file" accept="image/*" />
          <Input name="productSlugs" label="Produtos citados (links ou slugs, separados por vírgula)" defaultValue={p?.productSlugs} hint="Aparecem no fim do post com botão de compra (até 8)." />
          <Input name="category" label="Categoria" defaultValue={p?.category} />
          <Input name="tags" label="Tags (separadas por vírgula)" defaultValue={p?.tags} />
          <Input name="slug" label="Endereço (slug)" defaultValue={p?.slug} />
          <Input name="seoTitle" label="Título SEO" maxLength={70} defaultValue={p?.seoTitle} />
        </div>
        <Input name="seoDescription" label="Descrição SEO" maxLength={170} defaultValue={p?.seoDescription} />
        <Input name="ctaTitle" label="Chamada da captura de lead no fim do post" defaultValue={p?.ctaTitle} placeholder="Quer saber dos próximos doces primeiro?" />
        <div className="grid-2">
          <div className="field"><label htmlFor="status">Situação</label><select id="status" name="status" defaultValue={p?.status ?? 'rascunho'}><option value="rascunho">Rascunho</option><option value="publicado">Publicado / agendado</option></select></div>
          <Input name="publishedAt" label="Data de publicação (futura = agendar)" type="datetime-local" defaultValue={toLocalInput(p?.publishedAt)} />
        </div>
        <button className="btn btn-red">Salvar post</button>
      </form>
      {p && <form action={deletePost} className="adm-block"><input type="hidden" name="id" value={p.id} /><ConfirmButton message="Excluir este post?">Excluir post</ConfirmButton></form>}
    </>
  );
}
