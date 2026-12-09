'use server';
// Ações do painel. TODAS começam com requireAdmin().
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { clientIp, loginAdmin, logoutAdmin, rateLimit, requireAdmin } from '@/lib/auth';
import { checkPassword, hashPassword } from '@/lib/password.mjs';
import { onlyDigits, slugify, toCents } from '@/lib/format';
import { moveStock, setOrderStatus } from '@/lib/orders';
import { enqueue, queueEmail } from '@/lib/jobs';
import { isFile, saveImage } from '@/lib/uploads';
import { DEFAULT_SETTINGS } from '@/lib/settings';
import { parseSpecials, type SpecialRate } from '@/lib/shipping';
import { instagramUrl, parseInstagram } from '@/lib/embeds';
import { parseProductSlugs } from '@/lib/post-content';
import { audit } from '@/lib/audit';
import { openSecret } from '@/lib/integrations';
import { verifyTotp } from '@/lib/totp';
import { isCountry, normCode } from '@/lib/countries';
import { normOrigin, UNITS, validGtin } from '@/lib/cadastro';

const s = (f: FormData, k: string, max = 300) => String(f.get(k) ?? '').trim().slice(0, max);
const n = (f: FormData, k: string) => { const v = Number(s(f, k).replace(',', '.')); return Number.isFinite(v) ? v : 0; };
const int = (f: FormData, k: string) => Math.max(0, Math.floor(n(f, k)));
const on = (f: FormData, k: string) => !!f.get(k);
/** datetime-local é interpretado no fuso de São Paulo. */
const date = (f: FormData, k: string) => { const v = s(f, k, 20); return v ? new Date(`${v}:00-03:00`) : null; };

function back(path: string, msg: string, type: 'ok' | 'erro' = 'ok'): never {
  revalidatePath('/', 'layout');
  redirect(`${path}${path.includes('?') ? '&' : '?'}${type}=${encodeURIComponent(msg)}`);
}
/** Executa a ação e transforma erros em mensagem na tela. */
async function run(path: string, ok: string, fn: () => Promise<unknown>): Promise<never> {
  let error = '';
  try { await fn(); } catch (e) {
    const err = e as { code?: string; message?: string };
    console.error('[admin]', e);
    error = err.code === 'P2002' ? 'Já existe um registro com esse identificador (slug, código ou e-mail).' : err.code ? 'Não foi possível salvar.' : err.message || 'Erro inesperado.';
  }
  back(path, error || ok, error ? 'erro' : 'ok');
}
const need = (cond: unknown, msg: string) => { if (!cond) throw new Error(msg); };

// ---------- sessão ----------
export async function adminLogin(f: FormData) {
  const email = s(f, 'email').toLowerCase();
  if (!(await rateLimit(`adm:${await clientIp()}`, 8, 900)) || !(await rateLimit(`adm:${email}`, 8, 900))) redirect('/admin/login?erro=Muitas+tentativas.+Aguarde+15+minutos.');
  const u = await db.adminUser.findUnique({ where: { email } });
  if (!checkPassword(String(f.get('password') ?? ''), u?.passwordHash) || !u?.active) {
    await audit({ name: email.slice(0, 60) }, 'login_falhou', 'e-mail ou senha incorretos');
    redirect('/admin/login?erro=E-mail+ou+senha+incorretos.');
  }
  // 2FA: só é pedido depois que a senha está certa. O mesmo código não vale duas vezes.
  if (u.totpEnabled && u.totpSecret) {
    const step = verifyTotp(openSecret(u.totpSecret), String(f.get('code') ?? '').replace(/\s/g, ''), u.totpLastStep);
    if (step == null) {
      await audit(u, 'login_2fa_falhou', 'código ausente, errado ou já usado');
      redirect('/admin/login?erro=Digite+o+c%C3%B3digo+de+6+d%C3%ADgitos+do+seu+aplicativo+autenticador.');
    }
    await db.adminUser.update({ where: { id: u.id }, data: { totpLastStep: step } });
  }
  await loginAdmin(u.id);
  await audit(u, 'login');
  redirect('/admin');
}
export async function adminLogout() {
  await logoutAdmin();
  redirect('/admin/login');
}

// ---------- pedidos ----------
export async function updateOrderStatus(f: FormData) {
  const me = await requireAdmin();
  const id = int(f, 'id');
  await run(`/admin/pedidos/${id}`, 'Status atualizado.', () => setOrderStatus(id, s(f, 'status'), me.name));
}
export async function updateOrderShipping(f: FormData) {
  const me = await requireAdmin();
  const id = int(f, 'id'), trackingCode = s(f, 'trackingCode', 60), notes = s(f, 'notes', 1000);
  await run(`/admin/pedidos/${id}`, 'Dados salvos.', async () => {
    const before = await db.order.findUniqueOrThrow({ where: { id }, include: { customer: true } });
    await db.order.update({ where: { id }, data: { trackingCode, notes } });
    if (trackingCode && trackingCode !== before.trackingCode) {
      await db.orderEvent.create({ data: { orderId: id, text: `Código de rastreio informado: ${trackingCode} (${me.name}).` } });
      await queueEmail(before.customer.email, `Rastreio do pedido ${before.code}`, before.code);
    }
  });
}

// ---------- fiscal ----------
export async function requeueNfe(f: FormData) {
  const me = await requireAdmin();
  const id = int(f, 'id'), to = s(f, 'back') === 'fiscal' ? '/admin/fiscal' : `/admin/pedidos/${id}`;
  await run(to, 'NF-e colocada na fila. Será enviada quando o Bling estiver conectado.', async () => {
    const o = await db.order.findUniqueOrThrow({ where: { id } });
    need(o.paymentStatus === 'aprovado', 'Só é possível emitir NF-e de pedido pago.');
    need(o.nfeStatus !== 'emitida', 'Este pedido já tem NF-e emitida.');
    await db.order.update({ where: { id }, data: { nfeStatus: 'aguardando_integracao', nfeError: '' } });
    if (!(await db.job.findFirst({ where: { type: 'nfe', status: { not: 'concluido' }, payload: JSON.stringify({ orderId: id }) } }))) await enqueue('nfe', { orderId: id });
    await db.orderEvent.create({ data: { orderId: id, text: `NF-e reenfileirada (${me.name}).` } });
  });
}
export async function registerNfe(f: FormData) {
  const me = await requireAdmin();
  const id = int(f, 'id'), nfeNumber = s(f, 'nfeNumber', 60), nfeUrl = s(f, 'nfeUrl', 500);
  await run(`/admin/pedidos/${id}`, 'NF-e registrada.', async () => {
    need(nfeNumber, 'Informe o número da nota.');
    need(!nfeUrl || /^https:\/\//.test(nfeUrl), 'O link do DANFE precisa começar com https://');
    const o = await db.order.findUniqueOrThrow({ where: { id } });
    need(o.paymentStatus === 'aprovado', 'Só é possível registrar NF-e de pedido pago.');
    await db.order.update({ where: { id }, data: { nfeStatus: 'emitida', nfeNumber, nfeUrl, nfeError: '' } });
    await db.job.updateMany({ where: { type: 'nfe', payload: JSON.stringify({ orderId: id }) }, data: { status: 'concluido' } });
    await db.orderEvent.create({ data: { orderId: id, text: `NF-e ${nfeNumber} registrada manualmente (${me.name}).` } });
  });
}

// ---------- produtos ----------
export async function saveProduct(f: FormData) {
  await requireAdmin();
  const id = int(f, 'id');
  let savedId = id;
  let error = '';
  try {
    const name = s(f, 'name', 150);
    need(name, 'Informe o nome do produto.');
    const slug = slugify(s(f, 'slug', 90) || name);
    need(slug, 'Slug inválido.');
    const data = {
      name, slug, brand: s(f, 'brand', 60), country: isCountry(f.get('country')) ? normCode(f.get('country')) : '', tagline: s(f, 'tagline', 160), description: s(f, 'description', 20000),
      active: on(f, 'active'), featured: on(f, 'featured'), viral: on(f, 'viral'),
      seoTitle: s(f, 'seoTitle', 70), seoDescription: s(f, 'seoDescription', 170), googleCategory: s(f, 'googleCategory', 200),
      ncm: onlyDigits(f.get('ncm')), cest: onlyDigits(f.get('cest')), taxOrigin: normOrigin(f.get('taxOrigin')),
      unit: UNITS.includes(s(f, 'unit', 4)) ? s(f, 'unit', 4) : 'UN', supplier: s(f, 'supplier', 120), internalNotes: s(f, 'internalNotes', 1000),
      weightGrams: int(f, 'weightGrams') || 100, heightCm: n(f, 'heightCm'), widthCm: n(f, 'widthCm'), lengthCm: n(f, 'lengthCm'),
    };
    need(!data.ncm || data.ncm.length === 8, 'O NCM tem 8 dígitos (ex.: 1704.90.10). Deixe em branco se ainda não souber.');
    need(!data.cest || data.cest.length === 7, 'O CEST tem 7 dígitos (ex.: 17.001.00), ou deixe em branco.');
    const categories = f.getAll('categories').map((v) => ({ id: Number(v) }));
    if (id) await db.product.update({ where: { id }, data: { ...data, categories: { set: categories } } });
    else {
      const price = toCents(f.get('price'));
      need(price > 0, 'Informe o preço.');
      const stock = int(f, 'stock');
      const p = await db.product.create({ data: { ...data, categories: { connect: categories }, variants: { create: { price, stock, movements: { create: { delta: stock, balance: stock, reason: 'Cadastro do produto' } } } } } });
      savedId = p.id;
    }
    const files = f.getAll('photos').filter(isFile).slice(0, 8);
    let position = await db.productImage.count({ where: { productId: savedId } });
    for (const file of files) await db.productImage.create({ data: { productId: savedId, url: await saveImage(file, 'produtos', 1200), alt: name, position: position++ } });
  } catch (e) {
    const err = e as { code?: string; message?: string };
    console.error('[admin]', e);
    error = err.code === 'P2002' ? 'Já existe um produto com esse endereço (slug).' : err.code ? 'Não foi possível salvar.' : err.message || 'Erro ao salvar.';
  }
  back(savedId ? `/admin/produtos/${savedId}` : '/admin/produtos/novo', error || 'Produto salvo.', error ? 'erro' : 'ok');
}

export async function imageAction(f: FormData) {
  await requireAdmin();
  const id = int(f, 'imageId'), productId = int(f, 'productId'), op = s(f, 'op');
  await run(`/admin/produtos/${productId}`, 'Fotos atualizadas.', async () => {
    if (op === 'delete') await db.productImage.deleteMany({ where: { id, productId } });
    else {
      const imgs = await db.productImage.findMany({ where: { productId }, orderBy: { position: 'asc' } });
      const ordered = [...imgs.filter((i) => i.id === id), ...imgs.filter((i) => i.id !== id)];
      await db.$transaction(ordered.map((i, position) => db.productImage.update({ where: { id: i.id }, data: { position } })));
    }
  });
}

export async function saveVariant(f: FormData) {
  await requireAdmin();
  const id = int(f, 'variantId'), productId = int(f, 'productId');
  await run(`/admin/produtos/${productId}`, 'Variação salva.', async () => {
    const price = toCents(f.get('price'));
    need(price > 0, 'Informe o preço.');
    const sku = s(f, 'sku', 60), gtin = onlyDigits(f.get('gtin')).slice(0, 14);
    need(!gtin || validGtin(gtin), 'EAN/GTIN inválido: confira os números (8, 12, 13 ou 14 dígitos).');
    // O Bling reconhece o produto pelo SKU: dois produtos com o mesmo SKU se misturariam nos pedidos.
    if (sku) need(!(await db.variant.findFirst({ where: { sku, id: { not: id || undefined } }, select: { id: true } })), 'Já existe outra variação com esse SKU. Use um código diferente.');
    const expiresRaw = s(f, 'expiresAt', 10);
    need(!expiresRaw || /^\d{4}-\d{2}-\d{2}$/.test(expiresRaw), 'Validade inválida.');
    const data = { name: s(f, 'name', 60) || 'Único', sku, gtin, expiresAt: expiresRaw ? new Date(`${expiresRaw}T12:00:00-03:00`) : null, location: s(f, 'location', 60), price, compareAt: toCents(f.get('compareAt')) || null, cost: toCents(f.get('cost')) || null, minStock: int(f, 'minStock'), active: on(f, 'active') };
    if (id) await db.variant.update({ where: { id, productId }, data });
    else await db.variant.create({ data: { ...data, productId, position: await db.variant.count({ where: { productId } }) } });
  });
}

export async function deleteProduct(f: FormData) {
  const me = await requireAdmin(true);
  const id = int(f, 'id');
  await run('/admin/produtos', 'Produto excluído.', async () => {
    const p = await db.product.findUnique({ where: { id }, select: { name: true, slug: true } });
    await db.product.delete({ where: { id } });
    await audit(me, 'produto_excluido', `${p?.name ?? id} (${p?.slug ?? ''})`);
  });
}

// ---------- estoque ----------
export async function adjustStock(f: FormData) {
  const me = await requireAdmin();
  const id = int(f, 'variantId'), delta = Math.trunc(n(f, 'delta'));
  await run('/admin/estoque', 'Estoque ajustado.', async () => {
    need(delta !== 0 && Math.abs(delta) <= 100000, 'Informe a quantidade (positiva para entrada, negativa para saída).');
    await db.$transaction((tx) => moveStock(tx, id, delta, s(f, 'reason', 120) || (delta > 0 ? 'Entrada manual' : 'Saída manual'), undefined, me.name));
  });
}

// ---------- cupons ----------
export async function saveCoupon(f: FormData) {
  const me = await requireAdmin(true);
  const id = int(f, 'id');
  await run('/admin/cupons', 'Cupom salvo.', async () => {
    const code = s(f, 'code', 40).toUpperCase().replace(/\s/g, ''), type = s(f, 'type');
    need(code, 'Informe o código.');
    need(['percent', 'fixed', 'free_shipping'].includes(type), 'Tipo inválido.');
    const value = type === 'fixed' ? toCents(f.get('value')) : type === 'percent' ? Math.floor(n(f, 'value')) : 0;
    need(type === 'free_shipping' || value > 0, 'Informe o valor do desconto.');
    need(type !== 'percent' || value <= 90, 'Percentual máximo: 90%.');
    const data = { code, type, value, minSubtotal: toCents(f.get('minSubtotal')), maxUses: int(f, 'maxUses') || null, firstPurchase: on(f, 'firstPurchase'), startsAt: date(f, 'startsAt'), endsAt: date(f, 'endsAt'), active: on(f, 'active') };
    if (id) await db.coupon.update({ where: { id }, data }); else await db.coupon.create({ data });
    await audit(me, 'cupom_salvo', `${code} (${type}${data.active ? '' : ', inativo'})`);
  });
}
export async function deleteCoupon(f: FormData) {
  const me = await requireAdmin(true);
  await run('/admin/cupons', 'Cupom excluído.', async () => {
    const c = await db.coupon.delete({ where: { id: int(f, 'id') } });
    await audit(me, 'cupom_excluido', c.code);
  });
}

// ---------- frete ----------
export async function saveRate(f: FormData) {
  const me = await requireAdmin(true);
  const id = int(f, 'id');
  await run('/admin/frete', 'Tarifa salva.', async () => {
    const name = s(f, 'name', 40), states = s(f, 'states', 200).toUpperCase().replace(/\s/g, '');
    need(name && /^(\*|[A-Z]{2}(,[A-Z]{2})*)$/.test(states), 'Informe o nome e os estados (ex.: SP,RJ ou *).');
    const data = { name, states, price: toCents(f.get('price')), extraKg: toCents(f.get('extraKg')), days: int(f, 'days') || 1, freeAbove: toCents(f.get('freeAbove')) || null, active: on(f, 'active') };
    if (id) await db.shippingRate.update({ where: { id }, data }); else await db.shippingRate.create({ data });
    await audit(me, 'frete_salvo', `${name} (${states})`);
  });
}
/** Retirada no local (grátis) para a faixa de CEP informada (padrão: Itapira-SP). */
export async function savePickup(f: FormData) {
  const me = await requireAdmin(true);
  await run('/admin/frete', 'Retirada no local salva.', async () => {
    const from = onlyDigits(s(f, 'pickupCepFrom', 12)), to = onlyDigits(s(f, 'pickupCepTo', 12));
    need(from.length === 8 && to.length === 8 && Number(from) <= Number(to), 'Informe a faixa de CEP completa, com 8 números (ex.: 13970-000 até 13974-999).');
    await putSettings({
      pickupOn: on(f, 'pickupOn') ? '1' : '0',
      pickupName: s(f, 'pickupName', 60) || DEFAULT_SETTINGS.pickupName,
      pickupInfo: s(f, 'pickupInfo', 300),
      pickupCepFrom: from,
      pickupCepTo: to,
    });
    await audit(me, 'retirada_salva', `${on(f, 'pickupOn') ? 'ligada' : 'desligada'} (${from} a ${to})`);
  });
}
/** Frete especial por faixa de CEP (ex.: "Frete Expresso – Itapira", R$ 8,00, horário a combinar pelo WhatsApp). */
async function loadSpecials() {
  const row = await db.setting.findUnique({ where: { key: 'specialShipping' } });
  return parseSpecials(row?.value ?? DEFAULT_SETTINGS.specialShipping);
}
export async function saveSpecial(f: FormData) {
  const me = await requireAdmin(true);
  const id = int(f, 'id');
  await run('/admin/frete#especiais', 'Frete especial salvo.', async () => {
    const name = s(f, 'name', 60);
    need(name, 'Dê um nome para o frete (ex.: Frete Expresso – Itapira).');
    const cepFrom = onlyDigits(s(f, 'cepFrom', 12)), cepTo = onlyDigits(s(f, 'cepTo', 12));
    need(cepFrom.length === 8 && cepTo.length === 8 && Number(cepFrom) <= Number(cepTo), 'Informe a faixa de CEP completa, com 8 números (ex.: 13970-000 até 13974-999).');
    const list = await loadSpecials();
    const data = { name, price: toCents(f.get('price')), cepFrom, cepTo, note: s(f, 'note', 200), freeAbove: toCents(f.get('freeAbove')) || null, active: on(f, 'active') };
    const next: SpecialRate[] = id && list.some((r) => r.id === id)
      ? list.map((r) => (r.id === id ? { ...r, ...data } : r))
      : [...list, { id: Math.max(0, ...list.map((r) => r.id)) + 1, ...data }];
    need(next.length <= 50, 'Limite de 50 fretes especiais.');
    await putSettings({ specialShipping: JSON.stringify(next) });
    await audit(me, 'frete_especial_salvo', `${name} (${cepFrom} a ${cepTo})`);
  });
}
export async function deleteSpecial(f: FormData) {
  const me = await requireAdmin(true);
  const id = int(f, 'id');
  await run('/admin/frete#especiais', 'Frete especial excluído.', async () => {
    const list = await loadSpecials();
    await putSettings({ specialShipping: JSON.stringify(list.filter((r) => r.id !== id)) });
    await audit(me, 'frete_especial_excluido', list.find((r) => r.id === id)?.name ?? String(id));
  });
}
export async function deleteRate(f: FormData) {
  const me = await requireAdmin(true);
  await run('/admin/frete', 'Tarifa excluída.', async () => {
    const r = await db.shippingRate.delete({ where: { id: int(f, 'id') } });
    await audit(me, 'frete_excluido', `${r.name} (${r.states})`);
  });
}

// ---------- conteúdo ----------
export async function saveBanner(f: FormData) {
  await requireAdmin();
  const id = int(f, 'id');
  await run('/admin/conteudo', 'Banner salvo.', async () => {
    const link = s(f, 'link', 300) || '/produtos';
    need(/^(\/(?!\/)|https:\/\/)/.test(link), 'O link precisa começar com / ou https://');
    const art = f.get('image'), slot = f.get('slotFile');
    const data: Record<string, unknown> = { title: s(f, 'title', 100) || 'Banner', link, alt: s(f, 'alt', 200), position: int(f, 'position'), active: on(f, 'active'), slotX: n(f, 'slotX'), slotY: n(f, 'slotY'), slotSize: n(f, 'slotSize'), slotH: n(f, 'slotH') || 32 };
    if (isFile(art)) data.image = await saveImage(art, 'banners', 1884);
    if (isFile(slot)) data.slotImage = await saveImage(slot, 'banners', 900, on(f, 'cutSlot'));
    else if (on(f, 'removeSlot')) data.slotImage = '';
    if (id) await db.banner.update({ where: { id }, data });
    else { need(data.image, 'Envie a arte do banner.'); await db.banner.create({ data: data as { title: string; image: string } }); }
  });
}
export async function deleteBanner(f: FormData) {
  await requireAdmin();
  await run('/admin/conteudo', 'Banner excluído.', () => db.banner.delete({ where: { id: int(f, 'id') } }));
}
export async function savePage(f: FormData) {
  await requireAdmin();
  const slug = s(f, 'slug', 90);
  await run(`/admin/conteudo/${slug}`, 'Página salva.', () => db.page.update({ where: { slug }, data: { title: s(f, 'title', 150), content: s(f, 'content', 60000) } }));
}

// ---------- blog ----------
export async function savePost(f: FormData) {
  await requireAdmin();
  const id = int(f, 'id');
  let savedId = id, error = '';
  try {
    const title = s(f, 'title', 150);
    need(title, 'Informe o título.');
    const status = s(f, 'status') === 'publicado' ? 'publicado' : 'rascunho';
    const publishedAt = date(f, 'publishedAt') ?? (status === 'publicado' ? new Date() : null);
    const cover = f.get('coverFile');
    const content = s(f, 'content', 60000);
    const data = {
      title, slug: slugify(s(f, 'slug', 90) || title), excerpt: s(f, 'excerpt', 300), content, category: s(f, 'category', 60), tags: s(f, 'tags', 200),
      seoTitle: s(f, 'seoTitle', 70), seoDescription: s(f, 'seoDescription', 170), ctaTitle: s(f, 'ctaTitle', 120), status, publishedAt,
      productSlugs: parseProductSlugs(s(f, 'productSlugs', 1500)).join(', '),
      ...(isFile(cover) ? { cover: await saveImage(cover, 'blog', 1400) } : {}),
    };
    if (id) await db.post.update({ where: { id }, data }); else savedId = (await db.post.create({ data })).id;
  } catch (e) {
    const err = e as { code?: string; message?: string };
    error = err.code === 'P2002' ? 'Já existe um post com esse endereço.' : err.code ? 'Não foi possível salvar.' : err.message || 'Erro ao salvar.';
  }
  back(savedId ? `/admin/blog/${savedId}` : '/admin/blog/novo', error || 'Post salvo.', error ? 'erro' : 'ok');
}
export async function deletePost(f: FormData) {
  await requireAdmin();
  await run('/admin/blog', 'Post excluído.', () => db.post.delete({ where: { id: int(f, 'id') } }));
}

// ---------- atendimento ----------
export async function moderateReview(f: FormData) {
  await requireAdmin();
  const id = int(f, 'id');
  await run('/admin/atendimento', 'Avaliação atualizada.', async () => {
    const op = s(f, 'op', 10);
    need(op === 'approve' || op === 'delete', 'Ação desconhecida.'); // nunca exclui por omissão
    if (op === 'approve') await db.review.update({ where: { id }, data: { approved: true } });
    else await db.review.delete({ where: { id } });
  });
}
export async function resolveMessage(f: FormData) {
  await requireAdmin();
  await run('/admin/atendimento', 'Mensagem marcada como resolvida.', () => db.contactMessage.update({ where: { id: int(f, 'id') }, data: { resolved: true } }));
}

// ---------- usuários ----------
export async function saveUser(f: FormData) {
  const me = await requireAdmin(true);
  const id = int(f, 'id');
  await run('/admin/usuarios', 'Usuário salvo.', async () => {
    const name = s(f, 'name', 80), email = s(f, 'email', 120).toLowerCase(), password = String(f.get('password') ?? '');
    const role = s(f, 'role') === 'admin' ? 'admin' : 'operacional';
    const active = on(f, 'active');
    need(name && email.includes('@'), 'Informe nome e e-mail.');
    need(!password || password.length >= 10, 'A senha precisa ter pelo menos 10 caracteres.');
    need(!(id === me.id && (!active || role !== 'admin')), 'Você não pode remover o próprio acesso de administrador.');
    if (id) {
      await db.adminUser.update({ where: { id }, data: { name, email, role, active, ...(password ? { passwordHash: hashPassword(password) } : {}) } });
      // trocar senha ou desativar encerra as outras sessões do usuário
      if ((password && id !== me.id) || !active) await db.session.deleteMany({ where: { adminId: id } });
    } else {
      need(password, 'Defina uma senha.');
      await db.adminUser.create({ data: { name, email, role, active, passwordHash: hashPassword(password) } });
    }
    await audit(me, 'usuario_salvo', `${email} (${role}${active ? '' : ', desativado'}${password ? ', senha definida' : ''})`);
  });
}

// ---------- configurações ----------
export async function saveSettings(f: FormData) {
  const me = await requireAdmin(true);
  await run('/admin/configuracoes', 'Configurações salvas.', async () => {
    const out: Record<string, string> = {};
    for (const key of Object.keys(DEFAULT_SETTINGS)) if (f.has(key)) out[key] = s(f, key, 1000);
    out.popupOn = on(f, 'popupOn') ? '1' : '0';
    for (const [k, nome] of [['reclameAquiUrl', 'Reclame Aqui'], ['googleReviewsUrl', 'Google']]) {
      out[k] = (out[k] ?? '').trim();
      need(!out[k] || /^https:\/\/[^\s]+$/.test(out[k]), `O link do ${nome} precisa começar com https:// e não ter espaços.`);
    }
    out.popupCoupon = (out.popupCoupon ?? '').toUpperCase().replace(/\s/g, '');
    need(/^[A-Z0-9_-]{0,30}$/.test(out.popupCoupon), 'O cupom do pop-up aceita só letras, números, - e _ (o mesmo código criado em Cupons).');
    need(out.popupOn !== '1' || (out.popupTitle ?? '').trim().length >= 3, 'Escreva o título do pop-up (ou desligue o pop-up).');
    const money = ['pixMin', 'installmentMin'];
    for (const k of money) if (k in out) out[k] = String(toCents(out[k]));
    const pct = Number(out.pixPercent), free = Number(out.installmentsFree), max = Number(out.installmentsMax);
    need(pct >= 0 && pct <= 50, 'Desconto do Pix deve ficar entre 0 e 50%.');
    need(Number.isInteger(free) && Number.isInteger(max) && free >= 1 && max >= free && max <= 12, 'Confira o parcelamento (sem juros ≤ máximo ≤ 12).');
    for (const k of ['clarityId', 'metaPixelId', 'gaId', 'gtmId', 'googleAdsId', 'googleAdsPurchaseLabel']) need(/^[A-Za-z0-9_-]*$/.test(out[k] ?? ''), 'IDs de pixel/tag aceitam apenas letras, números, - e _.');
    need(!out.clubGroupUrl || /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{10,}$/.test(out.clubGroupUrl), 'O link do grupo precisa ser um convite do WhatsApp (https://chat.whatsapp.com/...), sem nada depois do código.')
    need(!out.notifyEmail || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(out.notifyEmail), 'O e-mail do aviso de venda não é válido.');
    out.whatsapp = onlyDigits(out.whatsapp);
    await db.$transaction(Object.entries(out).map(([key, value]) => db.setting.upsert({ where: { key }, create: { key, value }, update: { value } })));
    await audit(me, 'configuracoes_salvas', Object.keys(out).join(', '));
  });
}

// ---------- barra de avisos e Instagram ----------
async function putSettings(values: Record<string, string>) {
  await db.$transaction(Object.entries(values).map(([key, value]) => db.setting.upsert({ where: { key }, create: { key, value }, update: { value } })));
}
export async function saveAnnouncement(f: FormData) {
  await requireAdmin();
  await run('/admin/conteudo', 'Barra de avisos atualizada.', async () => {
    const lines = s(f, 'announcement', 600).split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 8);
    await putSettings({ announcement: lines.join('\n'), announcementOn: on(f, 'announcementOn') ? '1' : '0' });
  });
}
export async function saveInstagramSection(f: FormData) {
  await requireAdmin();
  await run('/admin/instagram', 'Seção atualizada.', () => putSettings({ instagramTitle: s(f, 'instagramTitle', 80) || DEFAULT_SETTINGS.instagramTitle, instagramOn: on(f, 'instagramOn') ? '1' : '0' }));
}
export async function saveInstagram(f: FormData) {
  await requireAdmin();
  const id = int(f, 'id');
  await run('/admin/instagram', 'Publicação salva.', async () => {
    const parsed = parseInstagram(s(f, 'url', 300));
    need(parsed, 'Cole o link de uma publicação ou reel do Instagram.');
    const data: { url: string; caption: string; position: number; active: boolean; cover?: string } = { url: instagramUrl(parsed!), caption: s(f, 'caption', 90), position: int(f, 'position'), active: on(f, 'active') };
    const file = f.get('coverFile');
    if (isFile(file)) data.cover = await saveImage(file, 'blog', 800);
    else if (on(f, 'removeCover')) data.cover = '';
    if (id) await db.instagramPost.update({ where: { id }, data }); else await db.instagramPost.create({ data });
  });
}
export async function deleteInstagram(f: FormData) {
  await requireAdmin();
  await run('/admin/instagram', 'Publicação removida.', () => db.instagramPost.delete({ where: { id: int(f, 'id') } }));
}

// ---------- caixinha de sugestões ----------
export async function toggleSuggestion(f: FormData) {
  await requireAdmin();
  const id = int(f, 'id');
  await run('/admin/sugestoes', 'Sugestão atualizada.', async () => {
    const cur = await db.suggestion.findUniqueOrThrow({ where: { id } });
    await db.suggestion.update({ where: { id }, data: { read: !cur.read } });
  });
}
export async function deleteSuggestion(f: FormData) {
  await requireAdmin();
  await run('/admin/sugestoes', 'Sugestão excluída.', () => db.suggestion.delete({ where: { id: int(f, 'id') } }));
}
