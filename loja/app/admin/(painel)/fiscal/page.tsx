import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { brl, dateTimeBR, NFE_STATUS } from '@/lib/format';
import { requeueNfe } from '@/app/actions/admin';
import { blingPushProducts, blingSyncAll } from '@/app/actions/bling-orders';
import { ConfirmButton } from '@/components/admin/nav';
import { blingConnected } from '@/lib/bling-sync';
import { Stat, Table } from '@/components/admin/ui';

export const metadata = { title: 'Fiscal' };

export default async function Page() {
  await requireAdmin();
  const connected = await blingConnected();
  const [orders, missing, total] = await Promise.all([
    db.order.findMany({ where: { OR: [{ paymentStatus: 'aprovado' }, { nfeStatus: { not: 'nao_emitida' } }] }, include: { customer: true }, orderBy: { createdAt: 'desc' }, take: 200 }),
    db.product.count({ where: { active: true, ncm: '' } }),
    db.product.count({ where: { active: true } }),
  ]);
  return (
    <>
      <h1>Fiscal · NF-e</h1>
      {connected
        ? <div className="alert"><p>Bling conectado. Abra o pedido para enviá-lo ao Bling, gerar a NF-e (rascunho) e enviá-la à SEFAZ. Nota e rastreio voltam sozinhos para cá e para o cliente.</p><form action={blingSyncAll} style={{ marginTop: 10 }}><button className="btn btn-sm btn-lime">Sincronizar tudo com o Bling agora</button></form><form action={blingPushProducts} style={{ marginTop: 10 }}><ConfirmButton message="Cadastrar no Bling os produtos da loja que ainda não existem lá (só os que já têm NCM)? Produtos que já existem no Bling não são alterados." className="btn btn-sm btn-cream">Cadastrar produtos no Bling</ConfirmButton> <small className="muted">Envia só quem tem NCM e SKU; não altera o que já existe. Defina a origem fiscal em Integrações antes.</small></form></div>
        : <p className="alert">Conecte o Bling em Admin → Integrações para enviar pedidos, gerar NF-e e receber o rastreio. Enquanto isso, os pedidos pagos ficam na fila e você pode registrar a nota manualmente.</p>}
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
