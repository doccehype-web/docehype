import { Download } from 'lucide-react';
import { ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { feedItems } from '@/lib/feed';
import { Stat, Table } from '@/components/admin/ui';

export const metadata = { title: 'Feed Google Shopping' };

export default async function Page({ searchParams }: { searchParams: Promise<{ todos?: string }> }) {
  await requireAdmin();
  const items = await feedItems();
  const all = !!(await searchParams).todos;
  const problems = items.filter((i) => i.errors.length || i.warnings.length);
  const list = all ? items : problems;
  return (
    <>
      <h1>Feed Google Shopping</h1>
      <div className="stats">
        <Stat label="Itens no feed" value={items.filter((i) => !i.errors.length).length} />
        <Stat label="Bloqueados (erro)" value={items.filter((i) => i.errors.length).length} />
        <Stat label="Sem GTIN válido" value={items.filter((i) => !i.gtin).length} />
        <Stat label="Sem estoque" value={items.filter((i) => i.availability !== 'in_stock').length} />
      </div>
      <div className="toolbar">
        <a className="btn btn-sm" href="/feed/google.xml" target="_blank">Abrir XML <ExternalLink className="ic" aria-hidden /></a>
        <a className="btn btn-sm btn-cream" href="/admin/exportar/feed"><Download className="ic" aria-hidden /> Baixar CSV</a>
        <Link className="btn btn-sm btn-white" href={all ? '/admin/feed' : '/admin/feed?todos=1'}>{all ? 'Só com alertas' : 'Mostrar todos'}</Link>
      </div>
      <p className="alert">O feed se atualiza sozinho a partir do catálogo. No Merchant Center, cadastre o endereço <strong>/feed/google.xml</strong> com busca diária (depois do site publicado). O status de aprovação do Google só aparece lá: os alertas abaixo são uma checagem interna.</p>
      <div className="card">
        <Table head={['Item', 'Preço', 'GTIN', 'Alertas']} empty={!list.length}>
          {list.map((i) => <tr key={i.id}><td><Link href={`/admin/produtos/${i.productId}`}>{i.title}</Link></td><td>{i.price}</td><td>{i.gtin || '—'}</td><td>{i.errors.map((e) => <span key={e} className="pill pill-erro" style={{ marginRight: 4 }}>{e}</span>)}{i.warnings.map((w) => <span key={w} className="pill pill-pendente" style={{ marginRight: 4 }}>{w}</span>)}</td></tr>)}
        </Table>
      </div>
    </>
  );
}
