import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { deleteCategory, saveCategory } from '@/app/actions/categories';
import { ConfirmButton } from '@/components/admin/nav';
import { EmojiField } from '@/components/admin/emoji-field';
import { Check, Input } from '@/components/admin/ui';

export const metadata = { title: 'Categorias' };

type Cat = { id: number; name: string; slug: string; emoji: string; description: string; position: number; inMenu: boolean; parentId: number | null };

function CategoryForm({ c, parents, next }: { c?: Cat; parents: { id: number; name: string; emoji: string }[]; next: number }) {
  const k = c?.id ?? 'novo';
  return (
    <form action={saveCategory}>
      <input type="hidden" name="id" value={c?.id ?? 0} />
      <div className="grid-2">
        <Input name="name" label="Nome" defaultValue={c?.name} placeholder="ex.: Chocolates" required maxLength={40} />
        <Input name="slug" label="Endereço (slug)" defaultValue={c?.slug} hint={c ? 'Mudar o endereço quebra links já divulgados.' : 'Deixe em branco para criar a partir do nome.'} />
      </div>
      <EmojiField id={`emoji-${k}`} defaultValue={c?.emoji ?? '🍬'} />
      <Input name="description" label="Descrição curta (aparece na página da categoria)" defaultValue={c?.description} maxLength={200} />
      <div className="grid-3">
        <Input name="position" label="Ordem no menu" type="number" min={0} defaultValue={c?.position ?? next} hint="Menor aparece primeiro." />
        <div className="field">
          <label htmlFor={`parent-${k}`}>Categoria-mãe (opcional)</label>
          <select id={`parent-${k}`} name="parentId" defaultValue={c?.parentId ?? 0}>
            <option value={0}>Nenhuma (categoria principal)</option>
            {parents.filter((p) => p.id !== c?.id).map((p) => <option key={p.id} value={p.id}>{p.emoji} {p.name}</option>)}
          </select>
        </div>
      </div>
      <Check name="inMenu" label="Mostrar no menu da loja" defaultChecked={c?.inMenu ?? true} />
      <button className="btn btn-sm btn-red">{c ? 'Salvar categoria' : 'Criar categoria'}</button>
    </form>
  );
}

export default async function Page() {
  await requireAdmin();
  const cats = await db.category.findMany({ orderBy: [{ position: 'asc' }, { id: 'asc' }], include: { _count: { select: { products: true, children: true } }, parent: { select: { name: true } } } });
  const parents = cats.filter((c) => !c.parentId).map((c) => ({ id: c.id, name: c.name, emoji: c.emoji }));
  return (
    <>
      <h1>Categorias</h1>
      <p className="alert">
        As categorias aparecem no <strong>menu</strong> da loja e, quando têm produtos ativos, na <strong>home</strong> (“O que vai hoje?”). Para colocar um produto numa categoria, marque-a em Produtos → o produto → Categorias.
      </p>

      <div className="card pad adm-block"><details className="edit" open={!cats.length}><summary>+ Nova categoria</summary><CategoryForm parents={parents} next={cats.length + 1} /></details></div>

      {cats.map((c) => (
        <div className="card pad adm-block" key={c.id}>
          <details className="edit">
            <summary>
              <span style={{ fontSize: '1.4rem' }}>{c.emoji}</span> <strong>{c.name}</strong>
              <small className="muted"> · /categoria/{c.slug} · {c._count.products} {c._count.products === 1 ? 'produto' : 'produtos'}{c.parent ? ` · dentro de ${c.parent.name}` : ''}</small>
              {!c.inMenu && <span className="pill" style={{ marginLeft: 8 }}>fora do menu</span>}
            </summary>
            <CategoryForm c={c} parents={parents} next={c.position} />
            <form action={deleteCategory} style={{ marginTop: 12 }}>
              <input type="hidden" name="id" value={c.id} />
              <ConfirmButton message={`Excluir a categoria “${c.name}”? Os ${c._count.products} produtos NÃO são apagados, só deixam de estar nela. O endereço /categoria/${c.slug} deixa de existir.`}>Excluir categoria</ConfirmButton>
            </form>
          </details>
        </div>
      ))}
    </>
  );
}
