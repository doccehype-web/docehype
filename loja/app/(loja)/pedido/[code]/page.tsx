import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { getCustomer } from '@/lib/auth';
import { db } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { localNote } from '@/lib/shipping';
import { markPaid, simulationAllowed } from '@/lib/orders';
import { brl, dateTimeBR, NFE_STATUS, ORDER_STATUS, PAYMENT_METHOD } from '@/lib/format';
import { TrackOnce } from '@/components/tracking';
import { trackingUrl } from '@/lib/rastreio';
import { getOrCreatePix, mpConfigured, syncPixPayment, type PixData } from '@/lib/mercadopago';
import { payNow } from '@/app/actions/payment';
import { AutoRefresh } from '@/components/auto-refresh';
import { PixBox } from '@/components/pix-box';

export const metadata: Metadata = { title: 'Seu pedido', robots: { index: false }, referrer: 'no-referrer' };

async function simulate(form: FormData) {
  'use server';
  if (!(await simulationAllowed())) return;
  const o = await db.order.findUnique({ where: { accessToken: String(form.get('token')) } });
  if (!o) return;
  await markPaid(o.id, 'SIMULADO', 'simulação local');
  revalidatePath(`/pedido/${o.code}`);
  redirect(`/pedido/${o.code}?t=${o.accessToken}`);
}

export default async function Page({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ t?: string; mp?: string }> }) {
  const { code } = await params;
  const { t, mp } = await searchParams;
  const o = await db.order.findUnique({ where: { code }, include: { items: true, events: { orderBy: { createdAt: 'asc' } }, customer: true } });
  if (!o) notFound();
  const customer = await getCustomer();
  if (t !== o.accessToken && customer?.id !== o.customerId) notFound();
  const s = await getSettings();
  const note = o ? localNote(s, o.shippingMethod) : null;
  const waiting = o.status === 'aguardando_pagamento';
  const canSimulate = waiting && (await simulationAllowed());
  const mpOn = waiting && o.channel === 'site' && (await mpConfigured());
  // Pix direto: confere se já caiu (rede de segurança caso o aviso do Mercado Pago demore) e mostra o QR Code.
  let pix: PixData | null = null;
  if (mpOn && o.paymentMethod === 'pix') {
    let paidNow = false;
    try { paidNow = await syncPixPayment(o.id); } catch (e) { console.error('[pix] conferir', (e as Error).message); }
    if (paidNow) redirect(`/pedido/${o.code}?t=${o.accessToken}`);
    try { pix = await getOrCreatePix(o.id); } catch (e) { console.error('[pix] gerar', (e as Error).message); }
  }
  const MP_MSG: Record<string, string> = {
    ok: 'Recebemos o seu retorno do Mercado Pago. Assim que o pagamento for confirmado, este pedido muda para "pago" (costuma levar alguns segundos).',
    pendente: 'Seu pagamento está em análise no Mercado Pago. Avisamos por aqui quando for confirmado.',
    falhou: 'O pagamento não foi concluído. Você pode tentar de novo pelo botão abaixo.',
    erro: 'Não conseguimos abrir o pagamento agora. Tente de novo em instantes ou fale com a gente no WhatsApp.',
    espere: 'Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.',
    indisponivel: 'O pagamento por este pedido não está disponível agora.',
  };

  return (
    <div className="wrap section" style={{ maxWidth: 900 }}>
      {o.paymentStatus === 'aprovado' && o.channel === 'site' && (
        <TrackOnce event="purchase" onceKey={`dh_buy_${o.code}`} data={{ orderId: o.code, value: o.total, items: o.items.map((i) => ({ id: i.variantId ?? i.id, name: i.name, price: i.price, qty: i.qty })) }} />
      )}
      <div className="center" style={{ marginBottom: 24 }}>
        <img src="/brand/logo.png" alt="" style={{ height: 130, margin: '0 auto' }} />
        <h1 className="title">{o.status === 'cancelado' ? 'Pedido cancelado' : waiting ? 'Pedido recebido!' : 'Tudo certo com seu pedido!'}</h1>
        <p style={{ marginTop: 14, fontWeight: 800 }}>Pedido {o.code} · {dateTimeBR(o.createdAt)} · <span className={`pill pill-${o.status}`}>{ORDER_STATUS[o.status]}</span></p>
      </div>

      {waiting && (
        <div className="card pad" style={{ marginBottom: 22 }}>
          <h2>Pagamento via {PAYMENT_METHOD[o.paymentMethod]}</h2>
          {mpOn && mp && MP_MSG[mp] && <p className={`alert ${mp === 'ok' || mp === 'pendente' ? 'alert-ok' : 'alert-err'}`} role="status">{MP_MSG[mp]}</p>}
          {mpOn && (mp === 'ok' || mp === 'pendente') && <AutoRefresh />}
          {mpOn && pix ? (
            <>
              <PixBox code={pix.code} qrBase64={pix.qrBase64} total={brl(o.total)} expiresAt={pix.expiresAt} />
              <p className="muted" style={{ marginTop: 6, fontSize: '.86rem', textAlign: 'center' }}>Dúvida? Fale com a gente no <a href={`https://wa.me/${s.whatsapp}?text=${encodeURIComponent(`Pedido ${o.code}`)}`}>WhatsApp</a>.</p>
            </>
          ) : mpOn ? (
            <>
              <p style={{ margin: '10px 0' }}>{o.paymentMethod === 'pix' ? 'Você paga com Pix na página segura do Mercado Pago e volta para cá.' : 'Você paga na página segura do Mercado Pago (cartão e outras formas) e volta para cá.'}</p>
              <form action={payNow}><input type="hidden" name="token" value={o.accessToken} /><button className="btn btn-lime">{o.paymentMethod === 'pix' ? '💸 Pagar com Pix' : '💳 Pagar com Mercado Pago'}</button></form>
              <p className="muted" style={{ marginTop: 10, fontSize: '.86rem' }}>Dúvida? Fale com a gente no <a href={`https://wa.me/${s.whatsapp}?text=${encodeURIComponent(`Pedido ${o.code}`)}`}>WhatsApp</a>.</p>
            </>
          ) : canSimulate && o.channel === 'site' ? (
            <>
              <p style={{ margin: '10px 0' }}><strong>Modo demonstração:</strong> o Mercado Pago será conectado na fase final. Use o botão para simular a aprovação e testar o fluxo completo.</p>
              <form action={simulate}><input type="hidden" name="token" value={o.accessToken} /><button className="btn btn-lime">✅ Simular pagamento aprovado</button></form>
            </>
          ) : (
            <p style={{ marginTop: 10 }}>Fale com a gente no <a href={`https://wa.me/${s.whatsapp}?text=${encodeURIComponent(`Pedido ${o.code}`)}`}>WhatsApp</a> para concluir o pagamento.</p>
          )}
        </div>
      )}

      <div className="card pad" style={{ marginBottom: 22 }}>
        <h2 style={{ marginBottom: 10 }}>Resumo</h2>
        {o.items.map((i) => <div className="sumrow" key={i.id}><span>{i.qty}× {i.name}</span><span>{brl(i.price * i.qty)}</span></div>)}
        {o.discount > 0 && <div className="sumrow green"><span>{o.couponCode ? `Cupom ${o.couponCode}` : 'Desconto'}</span><span>− {brl(o.discount)}</span></div>}
        <div className="sumrow"><span>{o.cep ? `Frete (${o.shippingMethod}${o.shippingDays ? `, até ${o.shippingDays} dias úteis` : ''})` : o.shippingMethod}</span><span>{o.shipping ? brl(o.shipping) : 'Grátis'}</span></div>
        {o.pixDiscount > 0 && <div className="sumrow green"><span>Desconto Pix</span><span>− {brl(o.pixDiscount)}</span></div>}
        <div className="sumrow total"><span>Total</span><span>{brl(o.total)}</span></div>
        {note && <p style={{ marginTop: 12 }}>{note.icon} <strong>{note.title}</strong> {note.text}</p>}
        {o.cep && note?.icon !== '🏬' && <p style={{ marginTop: 12 }}>📍 {o.shipName} · {o.street}, {o.number} {o.complement} · {o.district} · {o.city}/{o.state} · CEP {o.cep}</p>}
        {o.trackingCode && <p>🚚 Rastreio: <strong>{o.trackingCode}</strong> · <a href={trackingUrl(o.trackingCode)} target="_blank" rel="noopener">acompanhar a entrega</a></p>}
        <p>🧾 Nota fiscal: {o.nfeUrl ? <a href={o.nfeUrl} target="_blank" rel="noopener">baixar DANFE {o.nfeNumber}</a> : NFE_STATUS[o.nfeStatus === 'aguardando_integracao' ? 'na_fila' : o.nfeStatus]}</p>
      </div>

      <div className="card pad">
        <h2 style={{ marginBottom: 10 }}>Andamento</h2>
        <ul className="timeline">{o.events.filter((e) => !/^(Preço alterado|Desconto manual|ATENÇÃO)/.test(e.text)).map((e) => <li key={e.id}><strong>{dateTimeBR(e.createdAt)}</strong>: {e.text.startsWith('Venda lançada') ? 'Pedido registrado pela loja.' : e.text.replace(/\s*\(.*\)\.$/, '.')}</li>)}</ul>
      </div>
      <p className="center" style={{ marginTop: 26 }}><Link href="/produtos" className="btn btn-red">Continuar comprando</Link></p>
    </div>
  );
}
