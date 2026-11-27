import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { brl, CHANNELS, dateTimeBR, onlyDigits, ORDER_STATUS, PAYMENT_METHOD } from '@/lib/format';
import { Table } from '@/components/admin/ui';

export const metadata = { title: 'Pedidos' };

export default async function Page({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; canal?: string }> }) {
  await requireAdmin();
  const { status, q, canal } = await searchParams;
  const orders = await db.order.findMany({
    where: {
      ...(status && status in ORDER_STATUS ? { status } : {}),
      ...(canal && canal in CHANNELS ? { channel: canal } : {}),
      ...(q ? { OR: [{ code: { contains: q, mode: 'insensitive' } }, { customer: { name: { contains: q, mode: 'insensitive' } } }, { customer: { email: { contains: q, mode: 'insensitive' } } }, ...(onlyDigits(q).length >= 4 ? [{ customer: { phone: { contains: onlyDigits(q) } } }] : [])] } : {}),
    },
    include: { customer: true }, orderBy: { createdAt: 'desc' }, take: 200,
  });
  return (
    <>
      <div className="adm-title"><h1>Pedidos</h1><Link className="btn btn-red btn-sm" href="/admin/pdv">+ Lançar venda (PDV)</Link></div>
      <div className="toolbar">
        <Link href="/admin/pedidos" className={`btn btn-sm ${!status ? 'btn-red' : 'btn-white'}`}>Todos</Link>
        {Object.entries(ORDER_STATUS).map(([k, v]) => <Link key={k} href={`/admin/pedidos?status=${k}`} className={`btn btn-sm ${status === k ? 'btn-red' : 'btn-white'}`}>{v}</Link>)}
      </div>
      <form className="toolbar"><input name="q" placeholder="Código, nome, e-mail ou telefone" defaultValue={q} />{status && <input type="hidden" name="status" value={status} />}<select name="canal" defaultValue={canal ?? ''} aria-label="Canal de venda"><option value="">Todos os canais</option>{Object.entries(CHANNELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select><button className="btn btn-sm">Buscar</button></form>
      <div className="card">
        <Table head={['Pedido', 'Data', 'Canal', 'Cliente', 'Pagamento', 'Status', 'NF-e', 'Total']} empty={!orders.length}>
          {orders.map((o) => (
            <tr key={o.id}>
              <td><Link href={`/admin/pedidos/${o.id}`}><strong>{o.code}</strong></Link></td><td>{dateTimeBR(o.createdAt)}</td><td><span className={`pill${o.channel === 'site' ? '' : ' pill-info'}`}>{CHANNELS[o.channel]}</span></td><td>{o.customer.name}<br /><small>{o.city ? `${o.city}/${o.state}` : 'retirada'}</small></td>
              <td>{PAYMENT_METHOD[o.paymentMethod]}<br /><span className={`pill pill-${o.paymentStatus}`}>{o.paymentStatus}</span></td>
              <td><span className={`pill pill-${o.status}`}>{ORDER_STATUS[o.status]}</span></td><td>{o.nfeStatus === 'emitida' ? <span className="pill pill-ok">emitida</span> : '—'}</td><td><strong>{brl(o.total)}</strong></td>
            </tr>
          ))}
        </Table>
      </div>
    </>
  );
}
