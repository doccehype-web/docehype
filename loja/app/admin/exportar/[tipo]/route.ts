import { getAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { feedItems } from '@/lib/feed';
import { parseAnswers, parsePicks } from '@/lib/hypebox';

/** Protege contra fórmulas maliciosas quando o CSV é aberto no Excel. */
const cell = (v: unknown) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};
const money = (c: number) => (c / 100).toFixed(2).replace('.', ',');

function csv(name: string, rows: unknown[][]) {
  return new Response('﻿' + rows.map((r) => r.map(cell).join(';')).join('\r\n'), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}.csv"`, 'Cache-Control': 'no-store' },
  });
}

export async function GET(req: Request, { params }: { params: Promise<{ tipo: string }> }) {
  const me = await getAdmin();
  if (!me) return new Response('Não autorizado', { status: 401 });
  const { tipo } = await params;

  if (tipo === 'financeiro' && me.role === 'admin') {
    const q = new URL(req.url).searchParams.get('mes') ?? '';
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(q)) return new Response('Mês inválido', { status: 400 });
    const start = new Date(`${q}-01T00:00:00-03:00`), end = new Date(start);
    end.setUTCMonth(end.getUTCMonth() + 1);
    const orders = await db.order.findMany({ where: { createdAt: { gte: start, lt: end } }, orderBy: { createdAt: 'asc' } });
    return csv(`extrato-${q}`, [['Data', 'Pedido', 'Canal', 'Vendedor', 'Referência', 'Forma', 'Parcelas', 'Status pagamento', 'Produtos', 'Descontos', 'Frete', 'Taxas', 'Total'],
      ...orders.map((o) => [o.createdAt.toISOString(), o.code, o.channel, o.createdBy, o.paymentRef, o.paymentMethod, o.installments, o.paymentStatus, money(o.subtotal), money(o.discount + o.pixDiscount), money(o.shipping), money(o.paymentFee), money(o.total)])]);
  }
  if (tipo === 'feed') {
    const items = await feedItems();
    return csv('feed-google', [['id', 'title', 'description', 'link', 'image_link', 'price', 'availability', 'brand', 'gtin', 'mpn', 'google_product_category', 'condition'],
      ...items.filter((i) => !i.errors.length).map((i) => [i.id, i.title, i.description, i.link, i.image, i.price, i.availability, i.brand, i.gtin, i.mpn, i.category, 'new'])]);
  }
  if (tipo === 'hypebox') {
    const rows = await db.boxResponse.findMany({ orderBy: { createdAt: 'desc' }, include: { order: { select: { code: true } } } });
    const parsed = rows.map((r) => ({ r, a: parseAnswers(r.answers) }));
    const titles = [...new Set(parsed.flatMap((p) => p.a.map((x) => x.title)))];
    return csv('hype-box-respostas', [['Data', 'Nome', 'WhatsApp', 'Tamanho', 'Situação', 'Pedido', 'Produtos escolhidos', ...titles],
      ...parsed.map(({ r, a }) => [r.createdAt.toISOString(), r.name, r.phone, r.tierName, r.status === 'em_pedido' ? 'em pedido' : 'só no carrinho', r.order?.code ?? '', (() => { const p = parsePicks(r.picks); return !p ? '' : p.items.length ? p.items.map((i) => i.name).join(' | ') : '100% surpresa'; })(), ...titles.map((t) => a.find((x) => x.title === t)?.a.join(' | ') ?? '')])]);
  }
  if (tipo === 'leads') {
    const leads = await db.lead.findMany({ orderBy: { createdAt: 'desc' } });
    return csv('leads', [['E-mail', 'Nome', 'Origem', 'Data'], ...leads.map((l) => [l.email, l.name, l.source, l.createdAt.toISOString()])]);
  }
  if (tipo === 'quiz') {
    const rows = await db.quizResult.findMany({ orderBy: { createdAt: 'desc' } });
    const parsed = rows.map((r) => { let a: { q: string; a: string }[] = []; try { a = JSON.parse(r.answers); } catch { /* histórico ilegível */ } return { r, a }; });
    const titles = [...new Set(parsed.flatMap((p) => p.a.map((x) => x.q)))];
    return csv('quiz-respostas', [['Data', 'Casa', 'Nome', 'E-mail', 'WhatsApp', ...titles],
      ...parsed.map(({ r, a }) => [r.createdAt.toISOString(), r.profileName, r.name, r.email, r.phone, ...titles.map((t) => a.find((x) => x.q === t)?.a ?? '')])]);
  }
  return new Response('Não encontrado', { status: 404 });
}
