import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { brl, dateTimeBR, NFE_STATUS } from '@/lib/format';
import { requeueNfe } from '@/app/actions/admin';
import { Stat, Table } from '@/components/admin/ui';

export const metadata = { title: 'Fiscal' };

export default async function Page() {
  await requireAdmin();
  const [orders, missing, total] = await Promise.all([
    db.order.findMany({ where: { OR: [{ paymentStatus: 'aprovado' }, { nfeStatus: { not: 'nao_emitida' } }] }, include: { customer: true }, orderBy: { createdAt: 'desc' }, take: 200 }),
    db.product.count({ where: { active: true, ncm: '' } }),
    db.product.count({ where: { active: true } }),
  ]);
  return (
    <>
      <h1>Fiscal · NF-e</h1>
      <p className="alert">A emissão automática pelo Bling (OAuth 2.0) será ligada na fase de integrações. Enquanto isso, os pedidos pagos ficam na fila e você pode registrar manualmente a nota emitida no Bling.</p>
      <div className="stats">
        <Stat label="Aguardando emissão" value={orders.filter((o) => o.paymentStatus === 'aprovado' && o.nfeStatus !== 'emitida').length} />
        <Stat label="Emitidas" value={orders.filter((o) => o.nfeStatus === 'emitida').length} />
        <Stat label="Com erro" value={orders.filter((o) => o.nfeStatus === 'erro').length} />
        <Stat label="Produtos sem NCM" value={`${missing}/${total}`} note={<Link href="/admin/produtos?filtro=sem-ncm">completar cadastro fiscal</Link>} />
      </div>
      <div className="card">
        <Table head={['Pedido', 'Data', 'Cliente', 'Total', 'NF-e', 'Erro', 'Ação']} empty={!orders.length}>
          {orders.map((o) => (
            <tr key={o.id}>
              <td><Link href={`/admin/pedidos/${o.id}`}>{o.code}</Link></td><td>{dateTimeBR(o.createdAt)}</td><td>{o.customer.name}{o.channel !== 'site' && <> <span className="pill pill-info">PDV</span></>}{!o.customer.cpf && <> <span className="pill pill-erro">sem CPF</span></>}</td><td>{brl(o.total)}</td>
              <td><span className={`pill pill-${o.nfeStatus}`}>{NFE_STATUS[o.nfeStatus]}</span> {o.nfeNumber}</td><td>{o.nfeError || '—'}</td>
              <td>{o.paymentStatus === 'aprovado' && o.nfeStatus !== 'emitida' && <form action={requeueNfe}><input type="hidden" name="id" value={o.id} /><input type="hidden" name="back" value="fiscal" /><button className="btn btn-sm btn-cream">Reenviar</button></form>}</td>
            </tr>
          ))}
        </Table>
      </div>
    </>
  );
}
