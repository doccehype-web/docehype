import { Trash2 } from 'lucide-react';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { centsInput } from '@/lib/format';
import { deleteProduct, imageAction, saveProduct, saveVariant } from '@/app/actions/admin';
import { ConfirmButton } from '@/components/admin/nav';
import { MarkdownEditor } from '@/components/admin/md-editor';
import { Check, Input } from '@/components/admin/ui';
import { FlagPicker } from '@/components/admin/flag-picker';
import { COUNTRIES } from '@/lib/countries';

export const metadata = { title: 'Produto' };

type V = { id: number; name: string; sku: string; gtin: string; price: number; compareAt: number | null; cost: number | null; stock: number; minStock: number; active: boolean };

function VariantForm({ productId, v }: { productId: number; v?: V }) {
  const form = `v${v?.id ?? 'novo'}`;
  return (
    <form id={form} action={saveVariant}>
      <input type="hidden" name="productId" value={productId} /><input type="hidden" name="variantId" value={v?.id ?? 0} />
      <div className="grid-3">
        <Input form={form} name="name" label="Nome da variação" defaultValue={v?.name ?? ''} placeholder="ex.: Morango, 500 ml" />
        <Input form={form} name="price" label="Preço (R$)" defaultValue={centsInput(v?.price)} inputMode="decimal" required />
        <Input form={form} name="compareAt" label="Preço “de” (riscado)" defaultValue={centsInput(v?.compareAt)} inputMode="decimal" />
        <Input form={form} name="sku" label="SKU" defaultValue={v?.sku} />
        <Input form={form} name="gtin" label="GTIN / EAN" defaultValue={v?.gtin} inputMode="numeric" />
        <Input form={form} name="cost" label="Custo (R$)" defaultValue={centsInput(v?.cost)} inputMode="decimal" />
        <Input form={form} name="minStock" label="Estoque mínimo" type="number" min={0} defaultValue={v?.minStock ?? 2} />
      </div>
      <Check name="active" label="Variação ativa" defaultChecked={v?.active ?? true} />
      <button className="btn btn-sm">{v ? 'Salvar variação' : 'Adicionar variação'}</button>
      {v && <span style={{ marginLeft: 12 }}>Estoque atual: <strong>{v.stock}</strong> · <Link href="/admin/estoque">movimentar</Link></span>}
    </form>
  );
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireAdmin();
  const { id } = await params;
  const isNew = id === 'novo';
  const p = isNew ? null : await db.product.findUnique({ where: { id: Number(id) || 0 }, include: { images: { orderBy: { position: 'asc' } }, variants: { orderBy: { position: 'asc' } }, categories: true } });
  if (!isNew && !p) notFound();
  const categories = await db.category.findMany({ orderBy: { position: 'asc' } });
  const has = new Set(p?.categories.map((c) => c.id));

  return (
    <>
      <p><Link href="/admin/produtos"><ArrowLeft className="ic" aria-hidden /> Produtos</Link>{p?.active && <> · <a href={`/produtos/${p.slug}`} target="_blank">ver na loja <ExternalLink className="ic" aria-hidden /></a></>}</p>
      <h1>{p?.name ?? 'Novo produto'}</h1>

      {p && (
        <div className="card pad">
          <h2>Fotos</h2>
          <div className="imgs">
            {p.images.map((im, i) => (
              <figure key={im.id}>
                <img src={im.url} alt={im.alt} />
                <form action={imageAction} className="row" style={{ justifyContent: 'center' }}>
                  <input type="hidden" name="productId" value={p.id} /><input type="hidden" name="imageId" value={im.id} />
                  {i === 0 ? <span className="pill pill-ok">capa</span> : <button name="op" value="cover" className="btn btn-sm btn-cream">Capa</button>}
                  <button name="op" value="delete" className="btn btn-sm btn-white" aria-label="Remover foto"><Trash2 className="ic" aria-hidden /></button>
                </form>
              </figure>
            ))}
            {!p.images.length && <p className="muted">Sem fotos. Envie abaixo e salve o produto.</p>}
          </div>
        </div>
      )}

      <form action={saveProduct} className="card pad adm-block" key={p?.updatedAt.toISOString()}>
        <input type="hidden" name="id" value={p?.id ?? 0} />
        <h2>Dados do produto</h2>
        <div className="grid-2">
          <Input name="name" label="Nome" defaultValue={p?.name} required />
          <Input name="brand" label="Marca" defaultValue={p?.brand} />
        </div>
        <Input name="tagline" label="Frase de destaque" defaultValue={p?.tagline} />
        <FlagPicker countries={COUNTRIES} defaultValue={p?.country} />
        <MarkdownEditor name="description" label="Descrição" defaultValue={p?.description} rows={12} />
        {isNew && <div className="grid-2"><Input name="price" label="Preço (R$)" inputMode="decimal" required /><Input name="stock" label="Estoque inicial" type="number" min={0} defaultValue={0} /></div>}
        <div className="field"><label htmlFor="photos">Adicionar fotos (até 8)</label><input id="photos" type="file" name="photos" multiple accept="image/*" /></div>
        <fieldset style={{ border: 0, marginBottom: 14 }}>
          <legend><strong>Categorias</strong> <a href="/admin/categorias" style={{ fontSize: '.85rem' }}>+ criar ou editar categorias</a></legend>
          <div className="row" style={{ gap: 16 }}>{categories.map((c) => <label key={c.id} className="check"><input type="checkbox" name="categories" value={c.id} defaultChecked={has.has(c.id)} /> {c.name}</label>)}</div>
        </fieldset>
        <Check name="active" label="Visível na loja" defaultChecked={p?.active ?? true} />
        <Check name="featured" label="Destaque nos lançamentos da home" defaultChecked={p?.featured} />
        <Check name="viral" label="Selo “viral”" defaultChecked={p?.viral} />

        <h2 style={{ marginTop: 20 }}>SEO e Google Shopping</h2>
        <div className="grid-2"><Input name="slug" label="Endereço (slug)" defaultValue={p?.slug} hint="Mudar o endereço quebra links já divulgados." /><Input name="seoTitle" label="Título SEO (até 70)" maxLength={70} defaultValue={p?.seoTitle} /></div>
        <Input name="seoDescription" label="Descrição SEO (até 170)" maxLength={170} defaultValue={p?.seoDescription} />
        <Input name="googleCategory" label="Categoria do Google" defaultValue={p?.googleCategory} />

        <h2 style={{ marginTop: 20 }}>Fiscal (Bling)</h2>
        <div className="grid-3"><Input name="ncm" label="NCM" defaultValue={p?.ncm} /><Input name="cest" label="CEST" defaultValue={p?.cest} /><Input name="taxOrigin" label="Origem (código)" defaultValue={p?.taxOrigin} /></div>

        <h2 style={{ marginTop: 20 }}>Peso e dimensões (frete)</h2>
        <div className="grid-2">
          <Input name="weightGrams" label="Peso (g)" type="number" min={1} defaultValue={p?.weightGrams ?? 100} />
          <Input name="heightCm" label="Altura (cm)" inputMode="decimal" defaultValue={p?.heightCm ?? 5} />
          <Input name="widthCm" label="Largura (cm)" inputMode="decimal" defaultValue={p?.widthCm ?? 10} />
          <Input name="lengthCm" label="Comprimento (cm)" inputMode="decimal" defaultValue={p?.lengthCm ?? 15} />
        </div>
        <button className="btn btn-red">Salvar produto</button>
      </form>

      {p && (
        <div className="card pad adm-block">
          <h2>Variações, preço e códigos</h2>
          {p.variants.map((v) => <details key={v.id} className="edit" open={p.variants.length === 1} style={{ marginBottom: 14 }}><summary>{v.name} · estoque {v.stock}</summary><VariantForm productId={p.id} v={v} /></details>)}
          <details className="edit"><summary>+ Nova variação (sabor ou tamanho)</summary><VariantForm productId={p.id} /></details>
        </div>
      )}
      {p && me.role === 'admin' && (
        <form action={deleteProduct} className="adm-block">
          <input type="hidden" name="id" value={p.id} />
          <ConfirmButton message="Excluir este produto definitivamente? Prefira desmarcar “Visível na loja”.">Excluir produto</ConfirmButton>
        </form>
      )}
    </>
  );
}
