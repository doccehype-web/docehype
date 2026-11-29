import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { brl } from '@/lib/format';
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
    include: { images: { orderBy: { position: 'asc' }, take: 1 }, variants: true }, orderBy: { name: 'asc' },
  }).then((rows) => (filtro === 'fiscal' ? rows.filter((p) => fiscalGaps(p, p.variants, origin).missing.length > 0) : rows));
  return (
    <>
      <h1>Produtos ({products.length})</h1>
      <div className="toolbar">
        <Link href="/admin/produtos/novo" className="btn btn-sm btn-red">+ Novo produto</Link>
        {[['', 'Todos'], ['ocultos', 'Ocultos'], ['sem-ean', 'Sem EAN'], ['sem-ncm', 'Sem NCM'], ['fiscal', 'Fiscal incompleto']].map(([k, v]) => <Link key={k} href={`/admin/produtos${k ? `?filtro=${k}` : ''}`} className={`btn btn-sm ${(filtro ?? '') === k ? 'btn-dark' : 'btn-white'}`}>{v}</Link>)}
      </div>
      <form className="toolbar"><input name="q" placeholder="Nome ou marca" defaultValue={q} /><button className="btn btn-sm">Buscar</button></form>
      <div className="card">
        <Table head={['', 'Produto', 'Marca', 'Preço', 'Estoque', 'Fiscal', 'Situação']} empty={!products.length}>
          {products.map((p) => {
            const stock = p.variants.reduce((a, v) => a + v.stock, 0);
            return (
              <tr key={p.id}>
                <td>{p.images[0] && <img className="thumb" src={p.images[0].url} alt="" loading="lazy" />}</td>
                <td><Link href={`/admin/produtos/${p.id}`}><strong>{p.name}</strong></Link>{p.variants.length > 1 && <small> · {p.variants.length} variações</small>}</td>
                <td>{p.brand || '—'}</td><td>{p.variants[0] ? brl(p.variants[0].price) : '—'}</td>
                <td><span className={`pill ${stock <= 0 ? 'pill-erro' : 'pill-ok'}`}>{stock}</span></td>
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
