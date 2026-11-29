import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { dateTimeBR } from '@/lib/format';
import { AUDIT_LABELS } from '@/lib/audit';
import { Table } from '@/components/admin/ui';

export const metadata = { title: 'Auditoria' };

export default async function Page() {
  await requireAdmin(true);
  // Guarda 180 dias.
  await db.auditLog.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 180 * 86400_000) } } });
  const [rows, failed] = await Promise.all([
    db.auditLog.findMany({ orderBy: { id: 'desc' }, take: 300 }),
    db.auditLog.count({ where: { action: { in: ['login_falhou', 'login_2fa_falhou'] }, createdAt: { gt: new Date(Date.now() - 86400_000) } } }),
  ]);
  return (
    <>
      <h1>Auditoria do painel</h1>
      <p className="alert">Registro de quem entrou e do que foi alterado (usuários, configurações, chaves, cupons, frete). Senhas e chaves nunca são gravadas aqui. Fica guardado por 180 dias.</p>
      {failed >= 5 && <p className="alert alert-err">⚠️ {failed} tentativas de login recusadas nas últimas 24 horas. Se não foram vocês, troque as senhas e ative o 2FA.</p>}
      <div className="card pad adm-block">
        <Table head={['Quando', 'Quem', 'O quê', 'Detalhe', 'IP']} empty={!rows.length}>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>{dateTimeBR(r.createdAt)}</td>
              <td>{r.adminName || '—'}</td>
              <td>{r.action.startsWith('login_') ? <span className="pill pill-cancelado">{AUDIT_LABELS[r.action] ?? r.action}</span> : AUDIT_LABELS[r.action] ?? r.action}</td>
              <td>{r.detail}</td>
              <td><small>{r.ip}</small></td>
            </tr>
          ))}
        </Table>
      </div>
    </>
  );
}
