import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { brl, centsInput } from '@/lib/format';
import { QuickCell } from '@/components/admin/quick-cell';
import { fiscalGaps } from '@/lib/cadastro';
import { getSettings } from '@/lib/settings';
import { Table } from '@/components/admin/ui';

export const metadata = { title: 'Produtos' };

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; filtro?: string }> }) {
  await requireAdmin();
  const { q, filtro } = await searchParams;
  const origin = (await getSettings()).blingOrigem;
  const products = await db.product.findMany({
    where: {
      ...(q ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { brand: { contains: q, mode: 'insensitive' } }] } : {}),
      ...(filtro === 'ocultos' ? { active: false } : {}),
      ...(filtro === 'sem-ean' ? { variants: { some: { gtin: '' } } } : {}),
      ...(filtro === 'sem-ncm' ? { ncm: '' } : {}),
    },
    include: { images: { orderBy: { position: 'asc' }, take: 1 }, variants: { orderBy: [{ position: 'asc' }, { id: 'asc' }] } }, orderBy: { name: 'asc' },
  }).then((rows) => (filtro === 'fiscal' ? rows.filter((p) => fiscalGaps(p, p.variants, origin).missing.length > 0) : rows));
  return (
    <>
      <h1>Produtos ({products.length})</h1>
      <div className="toolbar">
        <Link href="/admin/produtos/novo" className="btn btn-sm btn-red">+ Novo produto</Link>
        {[['', 'Todos'], ['ocultos', 'Ocultos'], ['sem-ean', 'Sem EAN'], ['sem-ncm', 'Sem NCM'], ['fiscal', 'Fiscal incompleto']].map(([k, v]) => <Link key={k} href={`/admin/produtos${k ? `?filtro=${k}` : ''}`} className={`btn btn-sm ${(filtro ?? '') === k ? 'btn-dark' : 'btn-white'}`}>{v}</Link>)}
      </div>
      <form className="toolbar"><input name="q" placeholder="Nome ou marca" defaultValue={q} /><button className="btn btn-sm">Buscar</button></form>
      <p className="muted" style={{ marginBottom: 8 }}>Dê <strong>2 cliques</strong> no nome, marca, preço ou estoque para alterar aqui mesmo (Enter salva, Esc cancela). Para o resto, use <strong>abrir</strong>.</p>
      <div className="card">
        <Table head={['', 'Produto', 'Marca', 'Preço', 'Estoque', 'Fiscal', 'Situação']} empty={!products.length}>
          {products.map((p) => {
            const many = p.variants.length > 1;
            const tag = (name: string) => many && <small className="muted">{name}: </small>;
            return (
              <tr key={p.id}>
                <td>{p.images[0] && <Link href={`/admin/produtos/${p.id}`}><img className="thumb" src={p.images[0].url} alt={`Abrir ${p.name}`} loading="lazy" /></Link>}</td>
                <td><QuickCell key={p.name} field="name" id={p.id} value={p.name} label={`nome de ${p.name}`}><strong>{p.name}</strong></QuickCell>{many && <small> · {p.variants.length} variações</small>} <Link href={`/admin/produtos/${p.id}`} className="qedit-open">abrir</Link></td>
                <td><QuickCell field="brand" id={p.id} value={p.brand} label={`marca de ${p.name}`}>{p.brand || '—'}</QuickCell></td>
                <td>{p.variants.length ? p.variants.map((v) => <div key={v.id}>{tag(v.name)}<QuickCell field="price" id={v.id} value={centsInput(v.price)} label={`preço de ${p.name}`}>{brl(v.price)}</QuickCell></div>) : '—'}</td>
                <td>{p.variants.length ? p.variants.map((v) => <div key={v.id}>{tag(v.name)}<QuickCell field="stock" id={v.id} value={String(v.stock)} label={`estoque de ${p.name}`}><span className={`pill ${v.stock <= 0 ? 'pill-erro' : 'pill-ok'}`}>{v.stock}</span></QuickCell></div>) : '—'}</td>
                <td>{(() => { const g = fiscalGaps(p, p.variants, origin); return g.missing.length ? <span className="pill pill-erro" title={g.missing.join(', ')}>falta {g.missing.length}</span> : <span className="pill pill-ok">ok</span>; })()}</td>
                <td>{p.active ? <span className="pill pill-ok">no site</span> : <span className="pill pill-pendente">oculto</span>} {p.featured && <span className="pill pill-info">destaque</span>} {p.viral && <span className="pill pill-hot">viral</span>}</td>
              </tr>
            );
          })}
        </Table>
      </div>
    </>
  );
}
