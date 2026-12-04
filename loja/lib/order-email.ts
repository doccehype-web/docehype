// E-mails de pedido (recebido, pago, enviado, entregue, cancelado) pelo Resend.
// Cada aviso vira um Job "email" no banco; aqui ele é montado a partir do pedido e enviado.
// Falhou ou sem chave do Resend? O job fica na fila e é reenviado sozinho (até 5 tentativas, por 3 dias).
import { db } from './db';
import { sendEmail } from './email';
import { getSecret } from './integrations';
import { getSettings } from './settings';
import { brl, ORDER_STATUS, PAYMENT_METHOD } from './format';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const INTRO: Record<string, string> = {
  aguardando_pagamento: 'Recebemos o seu pedido! Assim que o pagamento for confirmado, a gente segue com a separação.',
  pago: 'Pagamento aprovado! Já estamos cuidando do seu pedido.',
  separando: 'Seu pedido está sendo separado com carinho.',
  enviado: 'Seu pedido saiu para entrega!',
  entregue: 'Seu pedido foi entregue. Esperamos que você ame! 🍬',
  cancelado: 'Seu pedido foi cancelado. Se foi um engano, é só falar com a gente.',
};

export async function renderOrderEmail(code: string) {
  const [o, s] = await Promise.all([
    db.order.findUnique({ where: { code }, include: { items: true, boxResponses: { select: { id: true } } } }),
    getSettings(),
  ]);
  if (!o) return null;
  const site = (process.env.SITE_URL ?? '').startsWith('https://') ? (process.env.SITE_URL ?? '').replace(/\/$/, '') : '';
  const link = site ? `${site}/pedido/${o.code}?t=${o.accessToken}` : '';
  const row = (a: string, b: string, bold = false) => `<tr><td style="padding:4px 0;${bold ? 'font-weight:800;font-size:16px' : ''}">${a}</td><td style="padding:4px 0;text-align:right;${bold ? 'font-weight:800;font-size:16px' : ''}">${b}</td></tr>`;
  const items = o.items.map((i) => row(`${i.qty}× ${esc(i.name)}`, brl(i.price * i.qty))).join('');
  const extras = [
    o.discount > 0 ? row(o.couponCode ? `Cupom ${esc(o.couponCode)}` : 'Desconto', `− ${brl(o.discount)}`) : '',
    o.pixDiscount > 0 ? row('Desconto Pix', `− ${brl(o.pixDiscount)}`) : '',
    row(o.cep ? `Frete (${esc(o.shippingMethod)})` : esc(o.shippingMethod), o.shipping ? brl(o.shipping) : 'Grátis'),
  ].join('');
  const pickup = s.pickupOn === '1' && o.shippingMethod === s.pickupName
    ? `<p style="background:#e9f7d0;border:2px solid #24130a;border-radius:12px;padding:10px 14px">🏬 <strong>Retirada no local.</strong> ${esc(s.pickupInfo || 'Avisamos você quando o pedido estiver pronto para retirar.')}</p>`
    : '';
  const whats = s.whatsapp ? `https://wa.me/${s.whatsapp}?text=${encodeURIComponent(`Pedido ${o.code}`)}` : '';
  const pay = o.status === 'aguardando_pagamento'
    ? `<p style="background:#fff2c9;border:2px solid #24130a;border-radius:12px;padding:10px 14px"><strong>Pagamento via ${esc(PAYMENT_METHOD[o.paymentMethod] ?? o.paymentMethod)}.</strong> ${whats ? `Se precisar de ajuda para concluir, <a href="${esc(whats)}" style="color:#c42d06;font-weight:800">fale com a gente no WhatsApp</a>.` : ''}</p>`
    : '';
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;padding:24px;background:#fff7e6;color:#24130a;border:3px solid #24130a;border-radius:18px">
<h1 style="margin:0 0 6px;font-size:22px">Oi, ${esc(o.shipName.split(/\s+/)[0])}!</h1>
<p style="margin:0 0 4px">${esc(INTRO[o.status] ?? `Atualização do pedido: ${ORDER_STATUS[o.status] ?? o.status}.`)}</p>
<p style="margin:0 0 14px;color:#5a3d2b">Pedido <strong>${esc(o.code)}</strong> · ${esc(ORDER_STATUS[o.status] ?? o.status)}</p>${pay}
<table style="width:100%;border-collapse:collapse;border-top:2px dashed #dcc393;border-bottom:2px dashed #dcc393;margin:10px 0">${items}${extras}${row('Total', brl(o.total), true)}</table>
${pickup}
${o.boxResponses.length ? '<p>🎁 <strong>Hype Box:</strong> a gente monta a sua caixa com base no questionário que você respondeu.</p>' : ''}
${o.cep ? `<p style="margin:8px 0"><strong>Entrega:</strong> ${esc(o.street)}, ${esc(o.number)} ${esc(o.complement)} · ${esc(o.district)} · ${esc(o.city)}/${esc(o.state)} · CEP ${esc(o.cep)}</p>` : ''}
${o.trackingCode ? `<p style="margin:8px 0"><strong>Código de rastreio:</strong> ${esc(o.trackingCode)}</p>` : ''}
${link ? `<p style="margin:20px 0"><a href="${esc(link)}" style="background:#d4330a;color:#fff;font-weight:800;text-decoration:none;padding:13px 24px;border-radius:99px;border:3px solid #24130a;display:inline-block">Acompanhar meu pedido</a></p>` : ''}
<p style="font-size:12px;color:#5a3d2b;margin-top:24px">${esc(s.storeName)}${s.email ? ` · ${esc(s.email)}` : ''}<br>Você recebeu este e-mail por causa de uma compra feita na nossa loja.</p></div>`;
  return html;
}

/** Envia um job de e-mail. Sem chave do Resend, o job espera na fila. */
export async function deliverEmailJob(id: number) {
  const job = await db.job.findUnique({ where: { id } });
  if (!job || job.type !== 'email' || job.status === 'concluido' || job.status === 'erro') return 'skip';
  const p = JSON.parse(job.payload) as { to: string; subject: string; orderCode?: string; html?: string };
  const html = p.html ?? (p.orderCode ? await renderOrderEmail(p.orderCode) : null);
  if (!html) { await db.job.update({ where: { id }, data: { status: 'erro', lastError: 'Pedido não encontrado' } }); return 'erro'; }
  const r = await sendEmail({ to: p.to, subject: p.subject, html });
  if (r.skipped) return 'aguardando';
  const attempts = job.attempts + 1;
  await db.job.update({ where: { id }, data: r.ok ? { status: 'concluido', attempts, lastError: '' } : { attempts, lastError: 'Falha no envio pelo Resend', status: attempts >= 5 ? 'erro' : 'pendente' } });
  return r.ok ? 'enviado' : 'falhou';
}

let lastRetry = 0;
/** Reenvia e-mails que estavam esperando (Resend ainda sem chave) ou falharam. No máximo a cada 2 minutos. */
export async function retryEmails() {
  if (Date.now() - lastRetry < 120_000) return 0;
  lastRetry = Date.now();
  try {
    if (!(await getSecret('RESEND_API_KEY')) || !(await getSecret('emailFrom'))) return 0;
    const jobs = await db.job.findMany({ where: { type: 'email', status: { in: ['aguardando_integracao', 'pendente'] }, attempts: { lt: 5 }, createdAt: { gt: new Date(Date.now() - 3 * 86400_000) } }, orderBy: { id: 'asc' }, take: 20, select: { id: true } });
    let sent = 0;
    for (const j of jobs) if ((await deliverEmailJob(j.id)) === 'enviado') sent++;
    return sent;
  } catch (e) {
    console.error('[email-retry]', e);
    return 0;
  }
}
