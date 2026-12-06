import { parseAnswers, parsePicks, pickTotals, SODA_PRICE } from '@/lib/hypebox';
import { MapPin, Tag } from 'lucide-react';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { brl, CHANNELS, dateTimeBR, NFE_STATUS, ORDER_STATUS, PAYMENT_METHOD } from '@/lib/format';
import { whatsappLink, whatsappSummary } from '@/lib/whatsapp';
import { registerNfe, requeueNfe, updateOrderShipping, updateOrderStatus } from '@/app/actions/admin';
import { blingGenerateNfe, blingSendNfe, blingSendOrder, blingSyncOrder } from '@/app/actions/bling-orders';
import { blingConnected } from '@/lib/bling-sync';
import { trackingUrl } from '@/lib/rastreio';
import { ConfirmButton } from '@/components/admin/nav';
import { Input, Table } from '@/components/admin/ui';

export const metadata = { title: 'Pedido' };

const NEXT: Record<string, string[]> = { aguardando_pagamento: ['pago'], pago: ['separando', 'enviado'], separando: ['enviado'], enviado: ['entregue'], entregue: [], cancelado: [] };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const o = await db.order.findUnique({ where: { id: Number((await params).id) || 0 }, include: { items: true, customer: true, events: { orderBy: { createdAt: 'desc' } }, boxResponses: { orderBy: { id: 'asc' } } } });
  if (!o) notFound();
  const paid = o.paymentStatus === 'aprovado';
  const bling = await blingConnected();
  const cfg = await getSettings();
  const pickup = !o.cep || (cfg.pickupOn === '1' && o.shippingMethod === cfg.pickupName);
  return (
    <>
      <p><Link href="/admin/pedidos"><ArrowLeft className="ic" aria-hidden /> Pedidos</Link></p>
      <h1>Pedido {o.code} <span className={`pill pill-${o.status}`}>{ORDER_STATUS[o.status]}</span></h1>
      <p style={{ marginBottom: 12 }}>Canal: <strong>{CHANNELS[o.channel]}</strong>{o.createdBy && <> · lançado por <strong>{o.createdBy}</strong></>} · {dateTimeBR(o.createdAt)}</p>
      <div className="toolbar">
        {NEXT[o.status]?.map((s) => (
          <form key={s} action={updateOrderStatus}><input type="hidden" name="id" value={o.id} /><input type="hidden" name="status" value={s} />
            {s === 'pago' ? <ConfirmButton className="btn btn-sm btn-lime" message="Confirmar que o pagamento foi recebido?">Marcar como pago</ConfirmButton> : <button className="btn btn-sm btn-lime">Marcar como {ORDER_STATUS[s].toLowerCase()}</button>}
          </form>
        ))}
        {o.status !== 'cancelado' && o.status !== 'entregue' && (
          <form action={updateOrderStatus}><input type="hidden" name="id" value={o.id} /><input type="hidden" name="status" value="cancelado" />
            <ConfirmButton message={paid ? 'Cancelar o pedido? O estoque volta. O ESTORNO no meio de pagamento precisa ser feito à parte.' : 'Cancelar o pedido e devolver os itens ao estoque?'}>Cancelar pedido</ConfirmButton>
          </form>
        )}
        {o.customer.phone && <a className="btn btn-sm btn-lime" href={whatsappLink(o.customer.phone, whatsappSummary(o))} target="_blank" rel="noopener">Enviar resumo no WhatsApp</a>}
        {paid && !pickup && <a className="btn btn-sm" href={`/admin/etiqueta/${o.id}`} target="_blank"><Tag className="ic" aria-hidden /> Gerar ticket de envio</a>}
      </div>

      <div className="adm-grid">
        <div className="card pad">
          <h2>Itens</h2>
          <Table head={['', 'Produto', 'Qtd', 'Total']}>
            {o.items.map((i) => <tr key={i.id}><td>{i.image && <img className="thumb" src={i.image} alt="" />}</td><td>{i.name}<br /><small>{brl(i.price)} cada</small></td><td>{i.qty}</td><td>{brl(i.price * i.qty)}</td></tr>)}
          </Table>
          {o.boxResponses.length > 0 && (
            <div className="alert" style={{ background: '#fff2c9' }}>
              <strong>🎁 Hype Box: respostas para montar a caixa</strong>
              {o.boxResponses.map((b, i) => (
                <details key={b.id} open={o.boxResponses.length === 1} style={{ marginTop: 8 }}>
                  <summary>Box {i + 1} · {b.tierName}</summary>
                  <dl style={{ margin: '8px 0 0' }}>{parseAnswers(b.answers).map((a) => <div key={a.q} style={{ marginBottom: 6 }}><dt style={{ fontWeight: 900 }}>{a.title}</dt><dd style={{ margin: 0, fontWeight: 600 }}>{a.a.join(', ')}</dd></div>)}</dl>
                  {(() => {
                    const p = parsePicks(b.picks);
                    if (!p) return null;
                    if (!p.items.length) return <p style={{ marginTop: 8 }}>🎲 <strong>Box 100% surpresa</strong>: sem produtos escolhidos.</p>;
                    const t = pickTotals(o.items.find((i) => i.name.includes(b.tierName))?.price ?? 0, p.items);
                    return (
                      <div style={{ marginTop: 8, padding: 10, background: '#e8f7d0', borderRadius: 8 }}>
                        <strong>🛒 Produtos escolhidos pelo cliente (já baixados do estoque)</strong>
                        <ul style={{ margin: '4px 0 0 18px' }}>{p.items.map((i) => <li key={i.v}>{i.name} · {brl(i.kind === 'refrigerante' ? SODA_PRICE : i.price)}</li>)}</ul>
                        <p style={{ marginTop: 4 }}>Escolhas: <strong>{brl(t.chosen)}</strong> · para a surpresa: <strong>{brl(t.surprise)}</strong></p>
                      </div>
                    );
                  })()}
                </details>
              ))}
            </div>
          )}
          <div className="sumrow"><span>Subtotal</span><span>{brl(o.subtotal)}</span></div>
          {o.discount > 0 && <div className="sumrow"><span>{o.couponCode ? `Cupom ${o.couponCode}` : 'Desconto'}</span><span>− {brl(o.discount)}</span></div>}
          {o.pixDiscount > 0 && <div className="sumrow"><span>Desconto Pix</span><span>− {brl(o.pixDiscount)}</span></div>}
          <div className="sumrow"><span>Frete {o.shippingMethod}</span><span>{brl(o.shipping)}</span></div>
          <div className="sumrow total"><span>Total</span><span>{brl(o.total)}</span></div>
          <p>{PAYMENT_METHOD[o.paymentMethod]}{o.paymentMethod === 'cartao' ? ` em ${o.installments}x` : ''} · <span className={`pill pill-${o.paymentStatus}`}>{o.paymentStatus}</span> {o.paymentRef && `· ref. ${o.paymentRef}`}</p>
        </div>
        <div className="card pad">
          <h2>Cliente e entrega</h2>
          <p><Link href={`/admin/clientes/${o.customerId}`}><strong>{o.customer.name}</strong></Link><br />{o.customer.email ?? 'sem e-mail'}<br />{o.customer.phone && <a href={whatsappLink(o.customer.phone)} target="_blank" rel="noopener">WhatsApp {o.customer.phone}</a>}<br />CPF {o.customer.cpf || '—'}</p>
          {pickup ? <p style={{ marginTop: 10 }}><strong>Retirada / entrega em mãos</strong>: sem envio.</p> : (
            <p style={{ marginTop: 10 }}><MapPin className="ic" aria-hidden /> {o.shipName}<br />{o.street}, {o.number} {o.complement}<br />{o.district} · {o.city}/{o.state}<br />CEP {o.cep}</p>
          )}
          <form action={updateOrderShipping} style={{ marginTop: 14 }}>
            <input type="hidden" name="id" value={o.id} />
            <Input name="trackingCode" label="Código de rastreio" defaultValue={o.trackingCode} />
            {o.trackingCode && <p style={{ marginTop: -6, marginBottom: 10 }}><a href={trackingUrl(o.trackingCode)} target="_blank" rel="noopener">Abrir rastreio <ExternalLink className="ic" aria-hidden /></a></p>}
            <div className="field"><label htmlFor="notes">Observações internas</label><textarea id="notes" name="notes" defaultValue={o.notes} /></div>
            <button className="btn btn-sm">Salvar</button>
          </form>
        </div>
        <div className="card pad">
          <h2>Nota fiscal</h2>
          <p><span className={`pill pill-${o.nfeStatus}`}>{NFE_STATUS[o.nfeStatus]}</span> {o.nfeNumber && `nº ${o.nfeNumber}`} {o.nfeUrl && <a href={o.nfeUrl} target="_blank" rel="noopener">DANFE <ExternalLink className="ic" aria-hidden /></a>}</p>
          {o.nfeError && <p className="alert alert-err">{o.nfeError}</p>}
          {bling && paid && (
            <div style={{ margin: '12px 0', padding: 12, border: '2px solid var(--ink)', borderRadius: 12 }}>
              <p><strong>Bling</strong> · {o.blingOrderId ? `pedido nº ${o.blingOrderId}` : 'pedido ainda não enviado'}{o.blingNfeId ? ` · NF-e id ${o.blingNfeId}` : ''}</p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                {!o.blingOrderId && <form action={blingSendOrder}><input type="hidden" name="id" value={o.id} /><button className="btn btn-sm btn-lime">Enviar pedido ao Bling</button></form>}
                {o.blingOrderId && !o.blingNfeId && <form action={blingGenerateNfe}><input type="hidden" name="id" value={o.id} /><button className="btn btn-sm btn-lime">Gerar NF-e no Bling (rascunho)</button></form>}
                {o.blingNfeId && o.nfeStatus !== 'emitida' && <form action={blingSendNfe}><input type="hidden" name="id" value={o.id} /><ConfirmButton message="Enviar a NF-e à SEFAZ? Depois de autorizada, só dá para cancelar pelo Bling.">Enviar NF-e à SEFAZ</ConfirmButton></form>}
                {o.blingOrderId && <form action={blingSyncOrder}><input type="hidden" name="id" value={o.id} /><button className="btn btn-sm btn-cream">Sincronizar (NF-e e rastreio)</button></form>}
              </div>
              <p className="muted" style={{ marginTop: 8, fontSize: '.85rem' }}>A NF-e é gerada como rascunho: confira no Bling e só então envie à SEFAZ. O código de rastreio chega sozinho quando a etiqueta é gerada no Bling.</p>
            </div>
          )}
          {paid && o.nfeStatus !== 'emitida' && (<>
            <form action={requeueNfe} style={{ margin: '12px 0' }}><input type="hidden" name="id" value={o.id} /><button className="btn btn-sm btn-cream">Reenviar para a fila</button></form>
            <form action={registerNfe}>
              <input type="hidden" name="id" value={o.id} />
              <p className="muted" style={{ marginBottom: 8 }}>Emitiu direto no Bling? Registre aqui para o cliente ver:</p>
              <Input name="nfeNumber" label="Número da NF-e" required />
              <Input name="nfeUrl" label="Link do DANFE (https)" />
              <button className="btn btn-sm">Registrar NF-e</button>
            </form>
          </>)}
          {!paid && <p className="muted">Disponível após o pagamento.</p>}
        </div>
        <div className="card pad">
          <h2>Histórico</h2>
          <ul className="timeline">{o.events.map((e) => <li key={e.id}><small>{dateTimeBR(e.createdAt)}</small><br />{e.text}</li>)}</ul>
          <p style={{ marginTop: 12 }}><a href={`/pedido/${o.code}?t=${o.accessToken}`} target="_blank">Ver como o cliente vê <ExternalLink className="ic" aria-hidden /></a></p>
        </div>
      </div>
    </>
  );
}
