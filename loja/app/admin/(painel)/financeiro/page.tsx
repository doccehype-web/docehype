import { Download } from 'lucide-react';
import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { brl, CHANNELS, dateTimeBR, PAYMENT_METHOD } from '@/lib/format';
import { Stat, Table } from '@/components/admin/ui';

export const metadata = { title: 'Financeiro' };

export default async function Page({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  await requireAdmin(true);
  const q = (await searchParams).mes ?? '';
  const mes = /^\d{4}-(0[1-9]|1[0-2])$/.test(q) ? q : new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }).slice(0, 7);
  const start = new Date(`${mes}-01T00:00:00-03:00`);
  const end = new Date(start); end.setUTCMonth(end.getUTCMonth() + 1);
  const orders = await db.order.findMany({ where: { createdAt: { gte: start, lt: end } }, orderBy: { createdAt: 'desc' }, include: { customer: true } });
  const by = (st: string) => orders.filter((o) => o.paymentStatus === st);
  const sum = (l: typeof orders, k: 'total' | 'paymentFee' | 'shipping' = 'total') => l.reduce((a, o) => a + o[k], 0);
  const approved = by('aprovado');
  return (
    <>
      <h1>Financeiro</h1>
      <form className="toolbar"><input type="month" name="mes" defaultValue={mes} aria-label="Mês" /><button className="btn btn-sm">Ver</button><a className="btn btn-sm btn-cream" href={`/admin/exportar/financeiro?mes=${mes}`}><Download className="ic" aria-hidden /> Extrato CSV</a></form>
      <div className="stats">
        <Stat label="Recebido" value={brl(sum(approved))} note={`${approved.length} pedidos`} />
        <Stat label="Pendente" value={brl(sum(by('pendente').filter((o) => o.status !== 'cancelado')))} />
        <Stat label="Estornado" value={brl(sum(by('estornado')))} />
        <Stat label="Frete cobrado" value={brl(sum(approved, 'shipping'))} />
        <Stat label="Taxas de pagamento" value={brl(sum(approved, 'paymentFee'))} note="informadas no PDV (Mercado Pago: fase final)" />
        {Object.entries(PAYMENT_METHOD).filter(([k]) => approved.some((o) => o.paymentMethod === k)).map(([k, v]) => <Stat key={k} label={v} value={brl(sum(approved.filter((o) => o.paymentMethod === k)))} />)}
        {Object.entries(CHANNELS).filter(([k]) => approved.some((o) => o.channel === k)).map(([k, v]) => <Stat key={k} label={`Canal: ${v}`} value={brl(sum(approved.filter((o) => o.channel === k)))} note={`${approved.filter((o) => o.channel === k).length} pedidos`} />)}
      </div>
      <p className="alert">A conciliação automática com o extrato e as taxas do Mercado Pago será ligada junto com a integração de pagamento.</p>
      <div className="card">
        <Table head={['Data', 'Pedido', 'Canal', 'Cliente', 'Forma', 'Pagamento', 'Referência', 'Total']} empty={!orders.length}>
          {orders.map((o) => <tr key={o.id}><td>{dateTimeBR(o.createdAt)}</td><td><Link href={`/admin/pedidos/${o.id}`}>{o.code}</Link></td><td>{CHANNELS[o.channel]}</td><td>{o.customer.name}</td><td>{PAYMENT_METHOD[o.paymentMethod]} {o.installments > 1 && `${o.installments}x`}</td><td><span className={`pill pill-${o.paymentStatus}`}>{o.paymentStatus}</span></td><td>{o.paymentRef || '—'}</td><td>{brl(o.total)}</td></tr>)}
        </Table>
      </div>
    </>
  );
}
