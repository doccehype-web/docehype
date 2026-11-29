import type { Metadata } from 'next';
import Link from 'next/link';
import { requireCustomer } from '@/lib/auth';
import { db } from '@/lib/db';
import { brl, dateBR, ORDER_STATUS } from '@/lib/format';
import { Empty } from '@/components/product-card';
import { trackingUrl } from '@/lib/rastreio';

export const metadata: Metadata = { title: 'Meus pedidos', robots: { index: false } };

export default async function Page() {
  const c = await requireCustomer();
  const orders = await db.order.findMany({ where: { customerId: c.id }, orderBy: { createdAt: 'desc' } });
  return (
    <div className="wrap section" style={{ maxWidth: 920 }}>
      <h1 className="title" style={{ marginBottom: 26 }}>Meus pedidos</h1>
      {!orders.length ? <Empty title="Nenhum pedido ainda"><Link href="/produtos">Fazer o primeiro</Link></Empty> : (
        <div className="card table-wrap">
          <table>
            <thead><tr><th>Pedido</th><th>Data</th><th>Status</th><th>Rastreio</th><th>NF-e</th><th>Total</th></tr></thead>
            <tbody>{orders.map((o) => (
              <tr key={o.id}>
                <td><Link href={`/pedido/${o.code}`}><strong>{o.code}</strong></Link></td><td>{dateBR(o.createdAt)}</td>
                <td><span className={`pill pill-${o.status}`}>{ORDER_STATUS[o.status]}</span></td>
                <td>{o.trackingCode ? <a href={trackingUrl(o.trackingCode)} target="_blank" rel="noopener">{o.trackingCode}</a> : '—'}</td><td>{o.nfeUrl ? <a href={o.nfeUrl} target="_blank" rel="noopener">2ª via</a> : '—'}</td><td>{brl(o.total)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <p style={{ marginTop: 18 }}><Link href="/conta">← Voltar</Link></p>
    </div>
  );
}
