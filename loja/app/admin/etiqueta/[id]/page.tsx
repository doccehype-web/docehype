import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { PrintButton } from '@/components/admin/nav';

export const metadata = { title: 'Ticket de envio' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const o = await db.order.findUnique({ where: { id: Number((await params).id) || 0 }, include: { items: true, customer: true } });
  if (!o || !o.cep) notFound(); // retirada em mãos não tem envio
  const s = await getSettings();
  const box = { border: '2px solid #000', borderRadius: 8, padding: 14, marginBottom: 12 };
  return (
    <main style={{ maxWidth: 560, margin: '20px auto', padding: 16, background: '#fff', color: '#000' }}>
      <style>{`@media print { .noprint { display:none } body { background:#fff } }`}</style>
      <div className="noprint" style={{ marginBottom: 14 }}><PrintButton /> <p className="muted">Ticket interno de separação e endereçamento. A etiqueta oficial dos Correios/transportadora virá da integração de frete (fase final).</p></div>
      <div style={box}><strong>DESTINATÁRIO</strong><p style={{ fontSize: '1.25rem' }}>{o.shipName}<br />{o.street}, {o.number} {o.complement}<br />{o.district}<br />{o.city}/{o.state}<br /><b>CEP {o.cep.replace(/^(\d{5})/, '$1-')}</b></p><p>{o.customer.phone}</p></div>
      <div style={box}><strong>REMETENTE</strong><p>{s.storeName} · {s.legalName}<br />{s.address} {s.originCep && `· CEP ${s.originCep}`}<br />CNPJ {s.cnpj}</p></div>
      <div style={box}>
        <strong>PEDIDO {o.code}</strong> · {o.shippingMethod} {o.trackingCode && `· ${o.trackingCode}`}
        <ul style={{ marginLeft: 18 }}>{o.items.map((i) => <li key={i.id}>[&nbsp;&nbsp;] {i.qty}× {i.name}</li>)}</ul>
      </div>
    </main>
  );
}
