import { Download, Mail } from 'lucide-react';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { dateTimeBR } from '@/lib/format';
import { moderateReview, resolveMessage } from '@/app/actions/admin';
import { ConfirmButton } from '@/components/admin/nav';
import { Table } from '@/components/admin/ui';

export const metadata = { title: 'Atendimento' };

export default async function Page() {
  await requireAdmin();
  const [messages, reviews, published, leads, leadCount, mails] = await Promise.all([
    db.contactMessage.findMany({ where: { resolved: false }, orderBy: { createdAt: 'desc' } }),
    db.review.findMany({ where: { approved: false }, include: { product: true }, orderBy: { createdAt: 'desc' } }),
    db.review.findMany({ where: { approved: true }, include: { product: true }, orderBy: { createdAt: 'desc' }, take: 30 }),
    db.lead.findMany({ orderBy: { createdAt: 'desc' }, take: 30 }),
    db.lead.count(),
    db.job.count({ where: { type: 'email', status: { not: 'concluido' } } }),
  ]);
  return (
    <>
      <h1>Atendimento e leads</h1>
      {mails > 0 && <p className="alert"><Mail className="ic" aria-hidden /> {mails} e-mails transacionais estão na fila. Eles só serão enviados depois que o serviço de e-mail for configurado.</p>}
      <div className="card pad">
        <h2>Mensagens do contato ({messages.length})</h2>
        <Table head={['Quando', 'De', 'Mensagem', '']} empty={!messages.length}>
          {messages.map((m) => <tr key={m.id}><td>{dateTimeBR(m.createdAt)}</td><td>{m.name}<br /><a href={`mailto:${m.email}`}>{m.email}</a><br />{m.phone}</td><td><strong>{m.subject}</strong><br />{m.message}</td><td><form action={resolveMessage}><input type="hidden" name="id" value={m.id} /><button className="btn btn-sm btn-lime">Resolvida</button></form></td></tr>)}
        </Table>
      </div>
      <div className="card pad">
        <h2>Avaliações para moderar ({reviews.length})</h2>
        <Table head={['Produto', 'Nota', 'Comentário e fotos', '']} empty={!reviews.length}>
          {reviews.map((r) => <tr key={r.id}><td>{r.product.name}</td><td>{'★'.repeat(r.rating)}</td><td><strong>{r.name}:</strong> {r.text}{r.verified && <> <span className="pill pill-ok">compra verificada</span></>}{r.photos && <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>{r.photos.split('\n').filter(Boolean).map((u) => <a key={u} href={u} target="_blank" rel="noopener"><img className="thumb" src={u} alt="Foto da avaliação" style={{ width: 64, height: 64, objectFit: 'cover' }} /></a>)}</div>}</td><td><form action={moderateReview} className="row"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="op" value="approve" /><button className="btn btn-sm btn-lime">Aprovar</button></form><form action={moderateReview} className="row" style={{ marginTop: 6 }}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="op" value="delete" /><ConfirmButton message="Excluir esta avaliação?">Excluir</ConfirmButton></form></td></tr>)}
        </Table>
      </div>
      <div className="card pad">
        <h2>Avaliações publicadas (últimas {published.length})</h2>
        <Table head={['Produto', 'Nota', 'Comentário', '']} empty={!published.length}>
          {published.map((r) => <tr key={r.id}><td>{r.product.name}</td><td>{'★'.repeat(r.rating)}</td><td><strong>{r.name}:</strong> {r.text}{r.photos && <> · {r.photos.split('\n').filter(Boolean).length} foto(s)</>}</td><td><form action={moderateReview} className="row"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="op" value="delete" /><ConfirmButton message="Remover esta avaliação do site?">Remover</ConfirmButton></form></td></tr>)}
        </Table>
      </div>
      <div className="card pad">
        <h2>Leads ({leadCount})</h2>
        <p style={{ marginBottom: 10 }}><a className="btn btn-sm btn-cream" href="/admin/exportar/leads"><Download className="ic" aria-hidden /> Exportar CSV</a></p>
        <Table head={['E-mail', 'Origem', 'Quando']} empty={!leads.length}>
          {leads.map((l) => <tr key={l.id}><td>{l.email}</td><td>{l.source}</td><td>{dateTimeBR(l.createdAt)}</td></tr>)}
        </Table>
      </div>
    </>
  );
}
