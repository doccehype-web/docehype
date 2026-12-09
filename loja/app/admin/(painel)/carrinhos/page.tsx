import { BadgeCheck, Banknote, Mail, ShoppingCart } from 'lucide-react';
import Link from 'next/link';
import { deleteSavedCart, saveCartSettings, sendAllReminders, sendCartReminder } from '@/app/actions/carts-admin';
import { ConfirmButton } from '@/components/admin/nav';
import { Check, Input, Stat, Table } from '@/components/admin/ui';
import { requireAdmin } from '@/lib/auth';
import { cartEmailHtml, describeLines, MAX_EMAILS, parseLines, recoveryLink, siteUrl, STAGES } from '@/lib/carts';
import { db } from '@/lib/db';
import { brl, dateTimeBR } from '@/lib/format';
import { getSecret } from '@/lib/integrations';
import { getSettings } from '@/lib/settings';

export const dynamic = 'force-dynamic';

const FILTERS = { todos: 'Todos', contato: 'Com contato', anonimos: 'Sem contato' } as const;

export default async function Carts({ searchParams }: { searchParams: Promise<{ ver?: string }> }) {
  const me = await requireAdmin();
  const admin = me.role === 'admin';
  const asked = (await searchParams).ver ?? '';
  const ver = asked === 'contato' || asked === 'anonimos' ? asked : 'todos';
  const month = new Date(Date.now() - 30 * 86400_000);
  const stale = new Date(Date.now() - 3600_000); // parado há 1 hora = abandonado
  const open = { orderCode: '', updatedAt: { lt: stale, gt: month } };
  const contact = { OR: [{ email: { not: '' } }, { phone: { not: '' } }] };

  let rows;
  try {
    rows = await db.savedCart.findMany({ where: { ...open, ...(ver === 'contato' ? contact : ver === 'anonimos' ? { email: '', phone: '' } : {}) }, orderBy: { updatedAt: 'desc' }, take: 60 });
  } catch (e) {
    console.error('[carrinhos]', e);
    return (<><div className="adm-title"><h1>Carrinhos abandonados</h1></div><div className="card pad"><p>Não consegui ler os carrinhos. Se o sistema acabou de ser atualizado, rode no terminal do servidor: <code>npx prisma db push --skip-generate</code>.</p></div></>);
  }
  const [s, summary, reachable, emailed, recovered, key, from, pending] = await Promise.all([
    getSettings(),
    db.savedCart.aggregate({ where: open, _count: true, _sum: { total: true } }),
    db.savedCart.count({ where: { ...open, ...contact } }),
    db.savedCart.count({ where: { emailsSent: { gt: 0 }, lastEmailAt: { gt: month } } }),
    db.savedCart.findMany({ where: { orderCode: { not: '' }, emailsSent: { gt: 0 }, orderedAt: { gt: month } }, orderBy: { orderedAt: 'desc' } }),
    getSecret('RESEND_API_KEY'),
    getSecret('emailFrom'),
    db.order.count({ where: { status: 'aguardando_pagamento' } }),
  ]);
  const paidOrders = recovered.length ? await db.order.findMany({ where: { code: { in: recovered.map((r) => r.orderCode) }, paymentStatus: 'aprovado' }, select: { code: true, total: true } }) : [];
  const paidByCode = new Map(paidOrders.map((o) => [o.code, o.total]));
  const lines = await Promise.all(rows.map((r) => describeLines(parseLines(r.items))));
  const ready = !!key && !!from && !!siteUrl();
  const sample = cartEmailHtml({ token: '0'.repeat(48), name: 'Maria' }, lines.find((l) => l.length) ?? [{ name: 'Produto de exemplo', qty: 2, total: 3980 }], s);
  const wa = (phone: string, name: string, token: string) =>
    `https://wa.me/55${phone}?text=${encodeURIComponent(`Oi${name ? `, ${name.split(/\s+/)[0]}` : ''}! Aqui é da ${s.storeName}. Vi que você separou uns doces e não finalizou. Seu carrinho está aqui: ${recoveryLink(token)}`)}`;

  return (
    <>
      <div className="adm-title">
        <h1>Carrinhos abandonados</h1>
        {admin && <form action={sendAllReminders}><ConfirmButton className="btn btn-red btn-sm" message="Enviar o lembrete por e-mail para todos os carrinhos dos últimos 7 dias que ainda não receberam?">Enviar para quem não recebeu</ConfirmButton></form>}
      </div>
      {!ready && <p className="alert">⚠️ O envio de e-mail ainda não está pronto. {!key || !from ? <>Preencha a chave do Resend e o remetente em <Link href="/admin/integracoes">Integrações</Link>.</> : <>Defina a variável <code>SITE_URL</code> no servidor.</>} O botão de WhatsApp já funciona.</p>}

      <div className="stats">
        <Stat icon={<ShoppingCart />} label="Abandonados (30 dias)" value={summary._count} note={`${reachable} com e-mail ou telefone`} />
        <Stat icon={<Banknote />} label="Valor parado" value={brl(summary._sum.total ?? 0)} />
        <Stat icon={<Mail />} label="Receberam lembrete" value={emailed} note="últimos 30 dias" />
        <Stat icon={<BadgeCheck />} label="Recuperados" value={recovered.length} note={`${brl(paidOrders.reduce((a, o) => a + o.total, 0))} já pagos`} />
      </div>
      {pending > 0 && <p style={{ marginBottom: 14 }}>Também há <Link href="/admin/pedidos?status=aguardando_pagamento">{pending} pedido(s) aguardando pagamento</Link>.</p>}

      <div className="card pad">
        <h2>Carrinhos parados há mais de 1 hora</h2>
        <nav className="an-period" aria-label="Filtro" style={{ marginBottom: 10 }}>
          {Object.entries(FILTERS).map(([k, label]) => <Link key={k} href={`/admin/carrinhos?ver=${k}`} className={`btn btn-sm ${k === ver ? 'btn-red' : 'btn-white'}`}>{label}</Link>)}
        </nav>
        <Table head={['Cliente', 'Itens', 'Valor', 'Foi até', 'Situação', 'Ações']} empty={!rows.length}>
          {rows.map((c, i) => (
            <tr key={c.id}>
              <td>{c.name || (c.email || c.phone ? '' : <span className="muted">Visitante sem contato</span>)}{c.email && <><br /><small>{c.email}</small></>}{c.phone && <><br /><small>{c.phone}</small></>}<br /><small className="muted">{dateTimeBR(c.updatedAt)}</small></td>
              <td><small>{lines[i].map((l) => `${l.qty}× ${l.name}`).join(', ') || '—'}</small></td>
              <td>{brl(c.total)}</td>
              <td><span className={`pill ${c.stage === 'pagamento' ? 'pill-hot' : c.stage === 'checkout' ? 'pill-info' : ''}`}>{STAGES[c.stage] ?? STAGES.carrinho}</span></td>
              <td>
                {c.optOut ? <span className="pill pill-cancelado">Não quer receber</span>
                  : c.emailsSent ? <><span className="pill pill-info">{c.emailsSent} lembrete(s)</span><br /><small>{c.lastEmailAt && dateTimeBR(c.lastEmailAt)}</small></>
                    : c.email ? <span className="pill pill-pendente">Aguardando lembrete</span> : <span className="pill">Sem e-mail</span>}
              </td>
              <td>
                <div className="an-actions">
                  {c.email && !c.optOut && c.emailsSent < MAX_EMAILS && <form action={sendCartReminder}><input type="hidden" name="id" value={c.id} /><button className="btn btn-sm">E-mail</button></form>}
                  {c.phone.length >= 10 && !c.optOut && <a className="btn btn-sm btn-white" href={wa(c.phone, c.name, c.token)} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
                  {admin && !c.optOut && <form action={deleteSavedCart}><input type="hidden" name="id" value={c.id} /><ConfirmButton message="Remover este carrinho da lista?">Remover</ConfirmButton></form>}
                </div>
              </td>
            </tr>
          ))}
        </Table>
      </div>

      <div className="card pad adm-block">
        <h2>Recuperados nos últimos 30 dias</h2>
        <Table head={['Pedido', 'Cliente', 'Comprou em', 'Pagamento']} empty={!recovered.length}>
          {recovered.slice(0, 15).map((r) => <tr key={r.id}><td>{r.orderCode}</td><td>{r.name || r.email}</td><td>{r.orderedAt && dateTimeBR(r.orderedAt)}</td><td>{paidByCode.has(r.orderCode) ? <span className="pill pill-pago">{brl(paidByCode.get(r.orderCode)!)}</span> : <span className="pill pill-pendente">Não pago</span>}</td></tr>)}
        </Table>
      </div>

      <div className="adm-grid adm-block">
        <div className="card pad">
          <h2>Lembrete por e-mail</h2>
          {admin ? (
            <form action={saveCartSettings}>
              <Check name="cartAuto" label="Enviar sozinho (1 lembrete por carrinho)" defaultChecked={s.cartAuto === '1'} />
              <Input name="cartHours" label="Horas de espera antes de enviar" type="number" min={1} max={72} defaultValue={s.cartHours} />
              <Input name="cartSubject" label="Assunto" defaultValue={s.cartSubject} maxLength={120} />
              <div className="field"><label htmlFor="cartText">Mensagem</label><textarea id="cartText" name="cartText" rows={4} maxLength={600} defaultValue={s.cartText} /></div>
              <Input name="cartCoupon" label="Cupom de desconto (opcional)" defaultValue={s.cartCoupon} maxLength={30} hint="Precisa existir em Cupons." />
              <button className="btn btn-red">Salvar</button>
            </form>
          ) : <p className="muted">Só administradores mudam o texto e o envio automático.</p>}
          <p className="muted" style={{ marginTop: 12, fontSize: '.84rem' }}>O e-mail só é conhecido quando o cliente está logado ou digita o e-mail no checkout. Cada carrinho aceita até {MAX_EMAILS} lembretes, com 12 horas de intervalo, e todo e-mail tem o link para parar de receber.</p>
        </div>
        <div className="card pad">
          <h2>Como o cliente vê</h2>
          <iframe className="an-preview" title="Prévia do lembrete" sandbox="" srcDoc={sample} />
        </div>
      </div>
    </>
  );
}
