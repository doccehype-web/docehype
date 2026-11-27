import type { InstagramPost } from '@prisma/client';
import { ExternalLink } from 'lucide-react';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { instagramConnected } from '@/lib/instagram';
import { deleteInstagram, saveInstagram, saveInstagramSection } from '@/app/actions/admin';
import { ConfirmButton } from '@/components/admin/nav';
import { Check, Input } from '@/components/admin/ui';

export const metadata = { title: 'Instagram' };

function PostForm({ p, next }: { p?: InstagramPost; next: number }) {
  const form = `ig${p?.id ?? 0}`;
  return (
    <form id={form} action={saveInstagram} key={p ? `${p.url}${p.cover}${p.position}${p.active}` : `novo${next}`}>
      <input type="hidden" name="id" value={p?.id ?? 0} />
      <Input form={form} name="url" label="Link da publicação ou reel" type="url" defaultValue={p?.url} placeholder="https://www.instagram.com/reel/..." required />
      <div className="grid-2">
        <Input form={form} name="caption" label="Legenda curta (opcional)" defaultValue={p?.caption} maxLength={90} />
        <Input form={form} name="position" label="Ordem" type="number" min={0} defaultValue={p?.position ?? next} />
      </div>
      <Input form={form} name="coverFile" label={p?.cover ? 'Trocar imagem de capa' : 'Imagem de capa (opcional)'} type="file" accept="image/*" hint="Com capa, o carrossel fica mais bonito e o player só abre no clique." />
      {p?.cover && <Check name="removeCover" label="Remover a capa" />}
      <Check name="active" label="Mostrar no site" defaultChecked={p?.active ?? true} />
      <button className="btn btn-sm">{p ? 'Salvar' : 'Adicionar publicação'}</button>
    </form>
  );
}

export default async function Page() {
  await requireAdmin();
  const [posts, s] = await Promise.all([db.instagramPost.findMany({ orderBy: [{ position: 'asc' }, { id: 'desc' }] }), getSettings()]);
  const connected = await instagramConnected();
  return (
    <>
      <h1>Instagram na home</h1>
      <p className="alert">
        {connected
          ? 'Conectado pela API oficial: as publicações mais recentes aparecem sozinhas (atualiza a cada hora). A lista abaixo só é usada se o Instagram não responder.'
          : <>Cole abaixo os links das publicações que devem aparecer, depois dos depoimentos. Para buscar sozinho, cole o token em <a href="/admin/integracoes#instagram">Integrações</a>.</>}
      </p>
      <form action={saveInstagramSection} className="card pad" key={`${s.instagramOn}${s.instagramTitle}`}>
        <h2>Seção na home</h2>
        <Input name="instagramTitle" label="Título da seção" defaultValue={s.instagramTitle} />
        <Check name="instagramOn" label="Mostrar a seção do Instagram" defaultChecked={s.instagramOn === '1'} />
        <button className="btn btn-sm">Salvar seção</button>
      </form>
      <div className="card pad"><details className="edit" open={!posts.length}><summary>+ Adicionar publicação</summary><PostForm next={posts.length} /></details></div>
      {posts.map((p) => (
        <div className="card pad" key={p.id}>
          <details className="edit">
            <summary>{p.position + 1}. {p.caption || p.url.replace(/^https:\/\/(www\.)?instagram\.com\//, '')} {!p.active && <span className="pill pill-pendente">oculto</span>}</summary>
            <p style={{ marginBottom: 12 }}>{p.cover && <img className="thumb" src={p.cover} alt="" />}<a href={p.url} target="_blank" rel="noopener">Abrir no Instagram <ExternalLink className="ic" aria-hidden /></a></p>
            <PostForm p={p} next={0} />
            <form action={deleteInstagram} style={{ marginTop: 10 }}><input type="hidden" name="id" value={p.id} /><ConfirmButton message="Remover esta publicação do site?">Remover</ConfirmButton></form>
          </details>
        </div>
      ))}
    </>
  );
}
