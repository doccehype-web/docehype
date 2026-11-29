import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { KINDS, videoEmbed } from '@/lib/cinema';
import { deleteMovie, deleteScene, saveMovie, saveScene } from '@/app/actions/extras-admin';
import { ConfirmButton } from '@/components/admin/nav';
import { Check, Input } from '@/components/admin/ui';
import { ProductPicker } from '@/components/admin/product-picker';

export const metadata = { title: 'Filme' };

type Props = { params: Promise<{ id: string }> };
type Opt = { id: number; name: string; brand: string };

function SceneForm({ movieId, products, sc, next }: { movieId: number; products: Opt[]; sc?: { id: number; title: string; character: string; note: string; image: string; videoUrl: string; productId: number | null; position: number }; next: number }) {
  const k = sc?.id ?? 'n';
  return (
    <form action={saveScene}>
      <input type="hidden" name="movieId" value={movieId} />
      <input type="hidden" name="id" value={sc?.id ?? 0} />
      <div className="grid-3">
        <Input name="title" label="Título da cena" defaultValue={sc?.title} placeholder='ex.: "Jantar com bolinhos"' required maxLength={120} />
        <Input name="character" label="Personagem" defaultValue={sc?.character} placeholder="ex.: Harry" maxLength={80} />
        <Input name="position" label="Ordem" type="number" min={0} defaultValue={sc?.position ?? next} />
      </div>
      <div className="field">
        <label htmlFor={`note${k}`}>O que acontece na cena</label>
        <textarea id={`note${k}`} name="note" rows={2} maxLength={400} defaultValue={sc?.note} placeholder="ex.: O personagem prova o doce pela primeira vez e se surpreende." />
      </div>
      <Input name="videoUrl" label="Vídeo da cena (opcional)" defaultValue={sc?.videoUrl} placeholder="https://www.youtube.com/watch?v=..." maxLength={300} hint="Cole o link de um vídeo do YouTube ou do Vimeo. Dica: no YouTube, clique com o botão direito no vídeo no momento da cena e copie “URL do vídeo no tempo atual”." />
      <div className="field">
        <label htmlFor={`img${k}`}>Foto da cena (opcional)</label>
        {sc?.image && <img src={sc.image} alt="" style={{ width: 160, display: 'block', borderRadius: 8, marginBottom: 6 }} />}
        <input id={`img${k}`} type="file" name="imageFile" accept="image/*" />
        <small className="muted">Use somente imagens que a Doce Hype tenha direito de usar (veja o aviso no topo da página).</small>
      </div>
      {sc?.image && <Check name="removeImage" label="Remover a foto atual" />}
      <div className="field">
        <label htmlFor={`prod${k}`}>Produto que aparece nesta cena (opcional)</label>
        <select id={`prod${k}`} name="productId" defaultValue={sc?.productId ?? 0}>
          <option value={0}>Nenhum em especial</option>
          {products.map((p) => <option key={p.id} value={p.id}>{p.name}{p.brand ? ` · ${p.brand}` : ''}</option>)}
        </select>
      </div>
      <button className="btn btn-sm btn-red">{sc ? 'Salvar cena' : 'Adicionar cena'}</button>
    </form>
  );
}

export default async function Page({ params }: Props) {
  await requireAdmin();
  const { id: raw } = await params;
  const isNew = raw === 'novo';
  const id = Number(raw);
  if (!isNew && !(Number.isInteger(id) && id > 0)) notFound();
  const [movie, products] = await Promise.all([
    isNew ? null : db.movie.findUnique({ where: { id }, include: { scenes: { orderBy: [{ position: 'asc' }, { id: 'asc' }] }, products: { select: { id: true } } } }),
    db.product.findMany({ select: { id: true, name: true, brand: true }, orderBy: { name: 'asc' } }),
  ]);
  if (!isNew && !movie) notFound();

  return (
    <>
      <p><Link href="/admin/cinema">← Voltar para Cinema</Link></p>
      <h1>{movie ? movie.title : 'Novo filme ou série'}</h1>
      <p className="alert">
        <strong>Direitos autorais:</strong> capas, fotos e trechos de filmes pertencem aos estúdios. Prefira <strong>vídeos do YouTube</strong> (trailers e
        canais oficiais, que o próprio site do vídeo exibe), imagens de divulgação liberadas pelo estúdio ou que você tenha autorização para usar.
        Preencha o campo “crédito” com a fonte.
      </p>

      <form action={saveMovie} className="card pad adm-block">
        <input type="hidden" name="id" value={movie?.id ?? 0} />
        <h2 style={{ marginBottom: 12 }}>Dados do filme ou série</h2>
        <div className="grid-3">
          <Input name="title" label="Nome" defaultValue={movie?.title} required maxLength={120} />
          <div className="field">
            <label htmlFor="kind">Tipo</label>
            <select id="kind" name="kind" defaultValue={movie?.kind ?? 'filme'}>{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          </div>
          <Input name="year" label="Ano" defaultValue={movie?.year} maxLength={12} placeholder="ex.: 2001" />
        </div>
        <div className="field">
          <label htmlFor="synopsis">Sinopse curta</label>
          <textarea id="synopsis" name="synopsis" rows={3} maxLength={800} defaultValue={movie?.synopsis} />
        </div>
        <div className="grid-2">
          <Input name="credit" label="Crédito das imagens/vídeos" defaultValue={movie?.credit} maxLength={200} placeholder="ex.: Imagens de divulgação: Warner Bros." />
          <Input name="position" label="Ordem na página" type="number" min={0} defaultValue={movie?.position ?? 0} />
        </div>
        <div className="field">
          <label htmlFor="coverFile">Capa / pôster</label>
          {movie?.cover && <img src={movie.cover} alt="" className="xadm-thumb" style={{ display: 'block', marginBottom: 6 }} />}
          <input id="coverFile" type="file" name="coverFile" accept="image/*" />
          <small className="muted">Imagem vertical (proporção 2:3, ex.: 800×1200).</small>
        </div>
        {movie?.cover && <Check name="removeCover" label="Remover a capa atual" />}
        <ProductPicker products={products} selected={movie?.products.map((p) => p.id) ?? []} label="Produtos que aparecem neste filme (mostrados no fim da página)" />
        <Check name="active" label="Mostrar na loja" defaultChecked={movie?.active ?? true} />
        <button className="btn btn-red">{movie ? 'Salvar filme' : 'Criar e adicionar cenas'}</button>
      </form>

      {movie && (
        <section id="cenas" className="card pad adm-block">
          <h2 style={{ marginBottom: 12 }}>Cenas ({movie.scenes.length})</h2>
          {movie.scenes.map((sc) => (
            <details key={sc.id} className="edit xadm-scene">
              <summary>
                {sc.title}{sc.character && <small className="muted"> · {sc.character}</small>}
                {sc.videoUrl && <small> · {videoEmbed(sc.videoUrl) ? '▶ vídeo' : '⚠ link inválido'}</small>}{sc.image && <small> · 🖼 foto</small>}
              </summary>
              <SceneForm movieId={movie.id} products={products} sc={sc} next={sc.position} />
              <form action={deleteScene} style={{ marginTop: 8 }}>
                <input type="hidden" name="movieId" value={movie.id} /><input type="hidden" name="id" value={sc.id} />
                <ConfirmButton message="Excluir esta cena?">Excluir cena</ConfirmButton>
              </form>
            </details>
          ))}
          <details className="edit xadm-scene" open={!movie.scenes.length}>
            <summary>+ Adicionar cena</summary>
            <SceneForm movieId={movie.id} products={products} next={movie.scenes.length + 1} />
          </details>
        </section>
      )}

      {movie && (
        <form action={deleteMovie} className="card pad adm-block">
          <input type="hidden" name="id" value={movie.id} />
          <h2 style={{ marginBottom: 8 }}>Excluir</h2>
          <p className="muted" style={{ marginBottom: 10 }}>Remove o filme e todas as cenas. Os produtos não são apagados. Se for só para tirar do ar, desmarque “Mostrar na loja”.</p>
          <ConfirmButton message={`Excluir "${movie.title}" e as cenas? Isso não pode ser desfeito.`}>Excluir filme</ConfirmButton>
        </form>
      )}
    </>
  );
}
