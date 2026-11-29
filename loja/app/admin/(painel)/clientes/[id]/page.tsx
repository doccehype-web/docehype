import { Mail, MapPin, Phone } from 'lucide-react';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { brl, dateTimeBR, ORDER_STATUS } from '@/lib/format';
import { Table } from '@/components/admin/ui';

export const metadata = { title: 'Cliente' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const c = await db.customer.findUnique({ where: { id: Number((await params).id) || 0 }, include: { addresses: true, orders: { orderBy: { createdAt: 'desc' } } } });
  if (!c) notFound();
  return (
    <>
      <p><Link href="/admin/clientes"><ArrowLeft className="ic" aria-hidden /> Clientes</Link></p>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <h1>{c.name}</h1>
        <Link href={`/admin/clientes/${c.id}/editar`} className="btn btn-sm btn-cream">Editar cadastro</Link>
      </div>
      <div className="card pad">
        <p><Mail className="ic" aria-hidden /> {c.email ?? 'sem e-mail'}<br /><Phone className="ic" aria-hidden /> {c.phone || '—'}<br />CPF {c.cpf || '—'}<br />{c.personType === 'J' && <><strong>Pessoa jurídica</strong>: {c.companyName || '—'} · CNPJ {c.cnpj || '—'} · IE {c.ieIndicator === '1' ? c.stateReg || '—' : c.ieIndicator === '2' ? 'isento' : 'não contribuinte'}<br /></>}Aceita novidades: {c.acceptsNews ? 'sim' : 'não'}<br />Consentimento LGPD: {c.consentAt ? dateTimeBR(c.consentAt) : '—'}</p>
        {c.notes && <p style={{ marginTop: 8 }}><strong>Observações:</strong> {c.notes}</p>}
        {c.addresses.map((a) => <p key={a.id} style={{ marginTop: 8 }}><MapPin className="ic" aria-hidden /> {a.label}: {a.street}, {a.number} · {a.city}/{a.state} · {a.cep}</p>)}
      </div>
      <div className="card adm-block">
        <Table head={['Pedido', 'Data', 'Status', 'Total']} empty={!c.orders.length}>
          {c.orders.map((o) => <tr key={o.id}><td><Link href={`/admin/pedidos/${o.id}`}>{o.code}</Link></td><td>{dateTimeBR(o.createdAt)}</td><td><span className={`pill pill-${o.status}`}>{ORDER_STATUS[o.status]}</span></td><td>{brl(o.total)}</td></tr>)}
        </Table>
      </div>
    </>
  );
}
