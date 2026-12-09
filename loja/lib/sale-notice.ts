// Aviso para a loja a cada venda do site paga. Sem Resend configurado, não faz nada.
import { db } from './db';
import { sendEmail } from './email';
import { getSettings } from './settings';
import { brl } from './format';

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export async function notifySale(orderId: number) {
  const o = await db.order.findUnique({ where: { id: orderId }, include: { items: true, customer: true } });
  if (!o || o.channel !== 'site') return; // venda do PDV é lançada pela própria equipe
  const s = await getSettings();
  const to = s.notifyEmail || s.email;
  if (!to) return;
  const site = (process.env.SITE_URL ?? '').replace(/\/$/, '');
  await sendEmail({
    to, subject: `🎉 Venda paga: ${brl(o.total)} · pedido ${o.code}`,
    html: `<h2>Nova venda no site</h2><p><b>${esc(o.customer.name)}</b> · ${esc(o.customer.phone)}</p><ul>${o.items.map((i) => `<li>${i.qty}× ${esc(i.name)}</li>`).join('')}</ul><p>Total: <b>${brl(o.total)}</b> · ${esc(o.shippingMethod)}</p>${site ? `<p><a href="${esc(site)}/admin/pedidos/${o.id}">Abrir o pedido no painel</a></p>` : ''}`,
  });
}
