import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { dateTimeBR } from '@/lib/format';
import { deleteSuggestion, toggleSuggestion } from '@/app/actions/admin';
import { ConfirmButton } from '@/components/admin/nav';
import { Table } from '@/components/admin/ui';

export const metadata = { title: 'Sugestões' };

export default async function Page() {
  await requireAdmin();
  const list = await db.suggestion.findMany({ orderBy: [{ read: 'asc' }, { createdAt: 'desc' }], take: 300 });
  const unread = list.filter((x) => !x.read).length;
  return (
    <>
      <h1>Caixinha de sugestões</h1>
      <p className="muted">Mensagens enviadas pelo rodapé da loja. {unread ? `${unread} ainda não lida(s).` : 'Tudo lido.'} Quem deixou um contato pode ser respondido por ele.</p>
      <div className="card">
        <Table head={['Quando', 'Sugestão', 'Quem', '']} empty={!list.length}>
          {list.map((x) => (
            <tr key={x.id}>
              <td>{dateTimeBR(x.createdAt)}{!x.read && <><br /><span className="pill pill-pendente">nova</span></>}</td>
              <td style={{ whiteSpace: 'pre-wrap' }}>{x.message}</td>
              <td>{x.name || <span className="muted">anônimo</span>}{x.contact && <><br /><small>{x.contact}</small></>}</td>
              <td>
                <form action={toggleSuggestion} className="row"><input type="hidden" name="id" value={x.id} /><button className="btn btn-sm btn-cream">{x.read ? 'Marcar como nova' : 'Marcar como lida'}</button></form>
                <form action={deleteSuggestion} className="row" style={{ marginTop: 6 }}><input type="hidden" name="id" value={x.id} /><ConfirmButton message="Excluir esta sugestão?">Excluir</ConfirmButton></form>
              </td>
            </tr>
          ))}
        </Table>
      </div>
    </>
  );
}
