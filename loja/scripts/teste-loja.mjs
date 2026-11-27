// Teste de ponta a ponta contra o servidor local: páginas, cálculo de preços, checkout,
// estoque, controle de acesso e feed. Cria um pedido de teste e o remove no final.
// Uso: com o servidor no ar, `node scripts/teste-loja.mjs`
import { PrismaClient } from '@prisma/client';
import { createHash, randomBytes } from 'node:crypto';
import { loadEnv } from './db.mjs';

loadEnv();
const BASE = process.env.TEST_URL || 'http://127.0.0.1:3000';
const db = new PrismaClient();
let failures = 0;
const check = (ok, label, extra = '') => { console.log(`${ok ? 'OK   ' : 'FALHA'} ${label} ${extra}`); if (!ok) failures++; };
const get = (path, headers = {}) => fetch(BASE + path, { redirect: 'manual', headers });
const post = (path, body, headers = { 'Content-Type': 'application/json' }) => fetch(BASE + path, { method: 'POST', headers, body: JSON.stringify(body) });

for (let i = 0; i < 60; i++) { try { await get('/'); break; } catch { await new Promise((r) => setTimeout(r, 1000)); } }

const email = `teste-${Date.now()}@exemplo.test`;
let orderId, variant, adminSession;
try {
  await db.rateLimit.deleteMany();
  const product = await db.product.findFirst({ where: { active: true, variants: { some: { stock: { gte: 5 }, price: { gte: 4000 } } } }, include: { variants: true, categories: true, images: true } });
  variant = product.variants[0];
  const post1 = await db.post.findFirst();

  // ---------- páginas públicas ----------
  for (const p of ['/', '/produtos', `/produtos/${product.slug}`, '/categoria/bebidas', '/marcas', '/marcas/monster', '/busca?q=fanta', '/carrinho', '/checkout', '/conta', '/sobre', '/contato', '/blog',
    '/politicas/trocas-e-devolucoes', '/politicas/politica-de-privacidade', '/politicas/termos-de-uso', '/politicas/faq', '/sitemap.xml', '/robots.txt', '/feed/google.xml', ...(post1 ? [] : []),
    product.images[0].url, '/brand/logo.png']) {
    const r = await get(p);
    check(r.status === 200, `GET ${p}`, String(r.status));
  }
  check((await get('/produtos/nao-existe')).status === 404, 'produto inexistente responde 404');
  check((await get('/quemsomos')).status === 308, 'endereço antigo redireciona');
  check((await get('/media/..%2F..%2F.env')).status === 404, 'rota de mídia não expõe arquivos');

  const html = await (await get(`/produtos/${product.slug}`)).text();
  check(html.includes('"@type":"Product"') && html.includes('"priceCurrency":"BRL"'), 'dados estruturados schema.org/Product');
  const xml = await (await get('/feed/google.xml')).text();
  check((xml.match(/<item>/g) || []).length > 50 && xml.includes('<g:price>'), 'feed do Google com itens', `${(xml.match(/<item>/g) || []).length} itens`);
  const found = await (await get('/api/search?q=avela')).json();
  check(found.length > 0, 'busca ignora acentos');

  // ---------- blog e envio de arquivos ----------
  const posts = await db.post.findMany({ where: { status: 'publicado' } });
  for (const bp of posts) check((await get(`/blog/${bp.slug}`)).status === 200, `post ${bp.slug}`);
  check((await fetch(BASE + '/admin/upload', { method: 'POST', body: new FormData() })).status === 401, 'envio de arquivo exige login');

  // ---------- preços ----------
  const quote = async (extra) => (await post('/api/quote', { items: [{ variantId: variant.id, qty: 1, price: 1 }], cep: '13970-000', ...extra })).json();
  let q = await quote({ method: 'pix' });
  check(q.subtotal === variant.price, 'preço vem do banco (ignora preço enviado pelo navegador)');
  check(q.shippingOptions.length === 2, 'frete calculado para CEP de SP');
  const qty = Math.ceil(15000 / variant.price);
  q = await (await post('/api/quote', { items: [{ variantId: variant.id, qty }], cep: '13970000', method: 'pix' })).json();
  if (qty <= variant.stock) check(q.pixDiscount === Math.round(q.subtotal * 0.05), '5% no Pix acima de R$150', `${q.pixDiscount}`);
  q = await quote({ method: 'pix' });
  check(variant.price >= 15000 || q.pixDiscount === 0, 'sem desconto Pix abaixo do mínimo');
  q = await quote({ coupon: 'NAOEXISTE' });
  check(q.couponError && q.discount === 0, 'cupom inválido é recusado');
  q = await (await post('/api/quote', { items: [{ variantId: variant.id, qty: 99 }] })).json();
  check(q.lines[0].qty === variant.stock, 'quantidade limitada ao estoque');

  // ---------- checkout ----------
  const base = {
    items: [{ variantId: variant.id, qty: 2 }], method: 'pix', consent: true, installments: 1,
    customer: { name: 'Cliente Teste', email, phone: '19999999999', cpf: '529.982.247-25' },
    address: { cep: '13970-000', street: 'Rua de Teste', number: '10', district: 'Centro', city: 'Itapira', state: 'SP' },
  };
  const opts = (await (await post('/api/quote', { items: base.items, cep: base.address.cep })).json()).shippingOptions;
  base.shippingId = opts[0].id;
  check((await post('/api/checkout', { ...base, customer: { ...base.customer, cpf: '111.111.111-11' } })).status === 400, 'CPF inválido barrado');
  check((await post('/api/checkout', { ...base, consent: false })).status === 400, 'sem consentimento barrado');
  check((await post('/api/checkout', base, { 'Content-Type': 'text/plain' })).status === 415, 'POST sem JSON barrado (CSRF)');
  const res = await post('/api/checkout', base);
  const created = await res.json();
  check(res.status === 200 && created.code, 'pedido criado', created.code || created.error);
  const order = await db.order.findUnique({ where: { code: created.code } });
  orderId = order?.id;
  check(order?.total === variant.price * 2 + opts[0].price - order.pixDiscount, 'total do pedido confere');
  check((await db.variant.findUnique({ where: { id: variant.id } })).stock === variant.stock - 2, 'estoque baixado');
  check((await db.job.count({ where: { type: 'email', payload: { contains: created.code } } })) === 1, 'e-mail na fila (não enviado)');
  check((await get(`/pedido/${created.code}?t=${created.token}`)).status === 200, 'confirmação abre com o token');
  check((await get(`/pedido/${created.code}`)).status === 404, 'confirmação sem token é bloqueada');

  // ---------- painel ----------
  const paths = ['/admin', '/admin/pedidos', `/admin/pedidos/${orderId}`, '/admin/produtos', `/admin/produtos/${product.id}`, '/admin/produtos/novo', '/admin/estoque', '/admin/clientes',
    `/admin/clientes/${order.customerId}`, '/admin/cupons', '/admin/frete', '/admin/financeiro', '/admin/fiscal', '/admin/feed', '/admin/conteudo', '/admin/conteudo/faq', '/admin/blog', '/admin/blog/novo',
    '/admin/atendimento', '/admin/instagram', '/admin/pdv', '/admin/usuarios', '/admin/configuracoes', `/admin/etiqueta/${orderId}`];
  for (const p of paths) {
    const r = await get(p);
    const body = r.status === 200 ? await r.text() : '';
    // redirect pode vir como 307 ou, com streaming, como 200 contendo apenas o redirecionamento
    check(r.status === 307 || body.includes('NEXT_REDIRECT'), `sem login: ${p} bloqueado`, String(r.status));
    check(!body.includes(email), `sem login: ${p} não vaza dados`);
  }
  check((await get('/admin/exportar/leads')).status === 401, 'exportação exige login');

  const token = randomBytes(32).toString('hex');
  const admin = await db.adminUser.findFirst({ where: { role: 'admin' } });
  adminSession = createHash('sha256').update(token).digest('hex');
  await db.session.create({ data: { id: adminSession, adminId: admin.id, expiresAt: new Date(Date.now() + 600000) } });
  const auth = { Cookie: `dh_admin=${token}` };
  for (const p of [...paths, '/admin/exportar/feed', '/admin/exportar/leads', '/admin/exportar/financeiro?mes=2026-11']) {
    const r = await get(p, auth);
    const body = await r.text();
    check(r.status === 200 && !body.includes('NEXT_REDIRECT') && !/"digest":"\d+"/.test(body), `logado: ${p}`, String(r.status));
  }
} catch (e) {
  console.error(e);
  failures++;
} finally {
  // ---------- limpeza ----------
  if (orderId) {
    await db.job.deleteMany({ where: { OR: [{ payload: { contains: email } }, { payload: JSON.stringify({ orderId }) }] } });
    await db.stockMovement.deleteMany({ where: { orderId } });
    await db.order.delete({ where: { id: orderId } });
    await db.variant.update({ where: { id: variant.id }, data: { stock: variant.stock } });
  }
  await db.customer.deleteMany({ where: { email } });
  if (adminSession) await db.session.deleteMany({ where: { id: adminSession } });
  await db.rateLimit.deleteMany();
  await db.$disconnect();
}
console.log(failures ? `\n${failures} verificação(ões) falharam.` : '\nTodas as verificações passaram.');
process.exit(failures ? 1 : 0);
