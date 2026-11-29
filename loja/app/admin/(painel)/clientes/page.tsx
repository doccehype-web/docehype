import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { brl, dateBR } from '@/lib/format';
import { Table } from '@/components/admin/ui';

export const metadata = { title: 'Clientes' };

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireAdmin();
  const { q } = await searchParams;
  const customers = await db.customer.findMany({
    where: q ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { email: { contains: q, mode: 'insensitive' } }, { phone: { contains: q } }] } : {},
    include: { orders: { where: { paymentStatus: 'aprovado' }, select: { total: true } }, _count: { select: { orders: true } } }, orderBy: { createdAt: 'desc' }, take: 300,
  });
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <h1>Clientes</h1>
        <Link href="/admin/clientes/novo" className="btn btn-red">+ Cadastrar cliente</Link>
      </div>
      <form className="toolbar"><input name="q" placeholder="Nome, e-mail ou telefone" defaultValue={q} /><button className="btn btn-sm">Buscar</button></form>
      <div className="card">
        <Table head={['Cliente', 'Contato', 'Pedidos', 'Total pago', 'Desde']} empty={!customers.length}>
          {customers.map((c) => <tr key={c.id}><td><Link href={`/admin/clientes/${c.id}`}>{c.name}</Link>{c.personType === 'J' && <small> (empresa)</small>}{!c.passwordHash && <small> (visitante)</small>}</td><td>{c.email ?? 'sem e-mail'}<br /><small>{c.phone}</small></td><td>{c._count.orders}</td><td>{brl(c.orders.reduce((a, o) => a + o.total, 0))}</td><td>{dateBR(c.createdAt)}</td></tr>)}
        </Table>
      </div>
    </>
  );
}
