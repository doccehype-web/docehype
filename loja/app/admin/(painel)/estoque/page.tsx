import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { dateTimeBR } from '@/lib/format';
import { adjustStock } from '@/app/actions/admin';
import { Table } from '@/components/admin/ui';

export const metadata = { title: 'Estoque' };

export default async function Page({ searchParams }: { searchParams: Promise<{ filtro?: string; q?: string }> }) {
  await requireAdmin();
  const { filtro, q } = await searchParams;
  const [all, moves] = await Promise.all([
    db.variant.findMany({ where: { product: q ? { name: { contains: q, mode: 'insensitive' } } : undefined }, include: { product: true }, orderBy: [{ product: { name: 'asc' } }] }),
    db.stockMovement.findMany({ include: { variant: { include: { product: true } } }, orderBy: { id: 'desc' }, take: 40 }),
  ]);
  const soon = new Date(Date.now() + 30 * 86_400_000);
  const expiring = all.filter((v) => v.expiresAt && v.expiresAt <= soon && v.stock > 0).sort((a, b) => a.expiresAt!.getTime() - b.expiresAt!.getTime());
  const list = all.filter((v) => (filtro === 'baixo' ? v.stock > 0 && v.stock <= v.minStock : filtro === 'esgotados' ? v.stock <= 0 : true));
  return (
    <>
      <h1>Estoque</h1>
      {expiring.length > 0 && (
        <div className="alert alert-err"><strong>Validade próxima ({expiring.length}):</strong>{' '}
          {expiring.slice(0, 12).map((v) => `${v.product.name}${v.name === 'Único' ? '' : ' - ' + v.name} (${v.expiresAt!.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}${v.expiresAt! < new Date() ? ', VENCIDO' : ''}, ${v.stock} un.)`).join(' · ')}{expiring.length > 12 && ' · ...'}
        </div>
      )}
      <div className="toolbar">{[['', 'Tudo'], ['baixo', 'Estoque baixo'], ['esgotados', 'Esgotados']].map(([k, v]) => <Link key={k} href={`/admin/estoque${k ? `?filtro=${k}` : ''}`} className={`btn btn-sm ${(filtro ?? '') === k ? 'btn-dark' : 'btn-white'}`}>{v}</Link>)}</div>
      <form className="toolbar"><input name="q" placeholder="Buscar produto" defaultValue={q} /><button className="btn btn-sm">Buscar</button></form>
      <div className="card">
        <Table head={['Produto', 'Atual', 'Mínimo', 'Movimentar (+ entrada / − saída)']} empty={!list.length}>
          {list.map((v) => (
            <tr key={v.id}>
              <td><Link href={`/admin/produtos/${v.productId}`}>{v.product.name}</Link>{v.name !== 'Único' && ` - ${v.name}`}</td>
              <td><span className={`pill ${v.stock <= 0 ? 'pill-erro' : v.stock <= v.minStock ? 'pill-aguardando_pagamento' : 'pill-ok'}`}>{v.stock}</span></td>
              <td>{v.minStock}</td>
              <td><form action={adjustStock} className="row"><input type="hidden" name="variantId" value={v.id} /><input name="delta" type="number" placeholder="Qtd" required aria-label="Quantidade" style={{ maxWidth: 100 }} /><input name="reason" placeholder="Motivo" aria-label="Motivo" /><button className="btn btn-sm">OK</button></form></td>
            </tr>
          ))}
        </Table>
      </div>
      <div className="card pad adm-block">
        <h2>Histórico de movimentações</h2>
        <Table head={['Quando', 'Produto', 'Mov.', 'Saldo', 'Motivo', 'Quem']} empty={!moves.length}>
          {moves.map((m) => <tr key={m.id}><td>{dateTimeBR(m.createdAt)}</td><td>{m.variant.product.name}</td><td><strong>{m.delta > 0 ? `+${m.delta}` : m.delta}</strong></td><td>{m.balance}</td><td>{m.reason}</td><td>{m.userName || 'sistema'}</td></tr>)}
        </Table>
      </div>
    </>
  );
}
