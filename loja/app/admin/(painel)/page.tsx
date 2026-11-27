import { Banknote, Clock, PackageX, Receipt, TrendingUp, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { brl, dateTimeBR, ORDER_STATUS } from '@/lib/format';
import { Stat, Table } from '@/components/admin/ui';

/** "AAAA-MM-DD" no fuso de São Paulo */
const day = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

export default async function Dashboard() {
  await requireAdmin();
  const now = new Date(), today = day(now), month = today.slice(0, 7);
  const since = new Date(Math.min(new Date(`${month}-01T00:00:00-03:00`).getTime(), now.getTime() - 14 * 864e5));
  const [paid, pending, recent, variants, leads] = await Promise.all([
    db.order.findMany({ where: { paymentStatus: 'aprovado', paidAt: { gte: since } }, select: { total: true, paidAt: true } }),
    db.order.count({ where: { status: 'aguardando_pagamento' } }),
    db.order.findMany({ orderBy: { createdAt: 'desc' }, take: 8, include: { customer: true } }),
    db.variant.findMany({ where: { active: true, product: { active: true } }, include: { product: true }, orderBy: { stock: 'asc' } }),
    db.lead.count(),
  ]);
  const sum = (l: typeof paid) => l.reduce((a, o) => a + o.total, 0);
  const todays = paid.filter((o) => day(o.paidAt!) === today), months = paid.filter((o) => day(o.paidAt!).startsWith(month));
  const days = Array.from({ length: 14 }, (_, i) => day(new Date(now.getTime() - (13 - i) * 864e5)));
  const series = days.map((d) => sum(paid.filter((o) => day(o.paidAt!) === d)));
  const max = Math.max(1, ...series);
  const low = variants.filter((v) => v.stock > 0 && v.stock <= v.minStock);
  const out = variants.filter((v) => v.stock <= 0);

  return (
    <>
      <div className="adm-title"><h1>Visão geral</h1><Link className="btn btn-red btn-sm" href="/admin/pdv">+ Lançar venda (PDV)</Link></div>
      <div className="stats">
        <Stat icon={<Banknote />} label="Vendas hoje" value={brl(sum(todays))} note={`${todays.length} pedidos pagos`} />
        <Stat icon={<TrendingUp />} label="Vendas no mês" value={brl(sum(months))} note={`${months.length} pedidos pagos`} />
        <Stat icon={<Receipt />} label="Ticket médio (mês)" value={brl(months.length ? Math.round(sum(months) / months.length) : 0)} />
        <Stat icon={<Clock />} label="Aguardando pagamento" value={pending} note={<Link href="/admin/pedidos?status=aguardando_pagamento">ver pedidos</Link>} />
        <Stat icon={<PackageX />} label="Estoque baixo" value={low.length} note={`${out.length} esgotados`} />
        <Stat icon={<UserPlus />} label="Leads captados" value={leads} />
      </div>
      <div className="card pad">
        <h2>Vendas pagas nos últimos 14 dias</h2>
        <div className="bars" role="img" aria-label={`Total no período: ${brl(series.reduce((a, b) => a + b, 0))}`}>{series.map((v, i) => <div key={days[i]} style={{ height: `${(v / max) * 100}%` }} title={`${days[i].split('-').reverse().join('/')}: ${brl(v)}`} />)}</div>
        <div className="bars-x">{days.map((d) => <span key={d}>{d.slice(8)}/{d.slice(5, 7)}</span>)}</div>
      </div>
      <div className="adm-grid adm-block">
        <div className="card pad">
          <h2>Últimos pedidos</h2>
          <Table head={['Pedido', 'Cliente', 'Status', 'Total']} empty={!recent.length}>
            {recent.map((o) => <tr key={o.id}><td><Link href={`/admin/pedidos/${o.id}`}>{o.code}</Link><br /><small>{dateTimeBR(o.createdAt)}</small></td><td>{o.customer.name}</td><td><span className={`pill pill-${o.status}`}>{ORDER_STATUS[o.status]}</span></td><td>{brl(o.total)}</td></tr>)}
          </Table>
        </div>
        <div className="card pad">
          <h2>Estoque baixo</h2>
          <Table head={['Produto', 'Estoque']} empty={!low.length}>
            {low.slice(0, 12).map((v) => <tr key={v.id}><td><Link href={`/admin/produtos/${v.productId}`}>{v.product.name}</Link></td><td><span className="pill pill-aguardando_pagamento">{v.stock}</span></td></tr>)}
          </Table>
          <p style={{ marginTop: 12 }}><Link href="/admin/estoque?filtro=esgotados">{out.length} produtos esgotados →</Link></p>
        </div>
      </div>
    </>
  );
}
