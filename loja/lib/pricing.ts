// Única fonte de verdade para valores. O navegador só envia ids e quantidades.
import { db } from './db';
import { getSettings } from './settings';
import { parcelOf, quoteShipping } from './shipping';
import { installmentOptions } from './installments';
import { brl } from './format';
import { BOX_IMAGE } from './hypebox-shared';

export type CartLine = { variantId: number; qty: number; box?: string };
export type QuoteInput = { items: CartLine[]; coupon?: string; cep?: string; shippingId?: number; method?: string; email?: string };

export async function buildQuote(input: QuoteInput) {
  const settings = await getSettings();
  const warnings: string[] = [];
  const wanted = new Map<number, number>();
  const boxWanted: { id: number; token: string }[] = [];
  for (const l of (Array.isArray(input.items) ? input.items : []).slice(0, 60)) {
    const id = Number(l?.variantId), qty = Math.floor(Number(l?.qty));
    if (!Number.isInteger(id) || id <= 0) continue;
    const box = typeof l?.box === 'string' ? l.box.trim().slice(0, 64) : '';
    if (box) { boxWanted.push({ id, token: box }); continue; }
    if (qty > 0) wanted.set(id, Math.min(99, (wanted.get(id) ?? 0) + qty));
  }
  // Hype Box: cada box só entra com o questionário (BoxResponse) do mesmo tamanho e ainda não usado em pedido.
  const boxTokens = new Map<number, string[]>();
  if (boxWanted.length) {
    const rows = await db.boxResponse.findMany({ where: { token: { in: boxWanted.map((b) => b.token) }, orderId: null } });
    const owner = new Map(rows.map((r) => [r.token, r.variantId]));
    const seen = new Set<string>();
    for (const b of boxWanted) {
      if (seen.has(b.token)) continue;
      seen.add(b.token);
      if (owner.get(b.token) !== b.id) { const w = 'Uma Hype Box perdeu o questionário (já foi usado ou venceu). Monte de novo em Hype Box.'; if (!warnings.includes(w)) warnings.push(w); continue; }
      boxTokens.set(b.id, [...(boxTokens.get(b.id) ?? []), b.token]);
    }
    for (const [id, toks] of boxTokens) wanted.set(id, Math.min(99, toks.length));
  }
  const variants = await db.variant.findMany({
    where: { id: { in: [...wanted.keys()] }, active: true, OR: [{ product: { active: true } }, { boxTier: { active: true } }] },
    include: { boxTier: true, product: { include: { images: { orderBy: { position: 'asc' }, take: 1 } } } },
  });
  if (variants.length < wanted.size) warnings.push('Um item do carrinho não está mais disponível.');

  let weight = 0;
  const parcelItems: Parameters<typeof parcelOf>[0] = [];
  const lines = variants.flatMap((v) => {
    const isBox = !!v.boxTier;
    let qty = wanted.get(v.id)!;
    const name = v.name === 'Único' ? v.product.name : `${v.product.name} - ${v.name}`;
    // Box sem questionário não vende, mesmo que alguém monte a requisição na mão.
    if (isBox && !boxTokens.get(v.id)?.length) { warnings.push(`${name}: responda o questionário da Hype Box.`); return []; }
    if (v.stock <= 0) { warnings.push(`${name} esgotou.`); return []; }
    if (qty > v.stock) { qty = v.stock; warnings.push(`${name}: só temos ${v.stock} em estoque.`); }
    weight += (v.boxTier?.weightGrams ?? v.product.weightGrams) * qty;
    // Hype Box usa a caixa padrão da loja; produto comum usa as medidas do cadastro.
    parcelItems.push(isBox ? { qty, weightGrams: v.boxTier?.weightGrams ?? 0, heightCm: 15, widthCm: 20, lengthCm: 25 } : { qty, weightGrams: v.product.weightGrams, heightCm: v.product.heightCm, widthCm: v.product.widthCm, lengthCm: v.product.lengthCm });
    const tokens = isBox ? (boxTokens.get(v.id) ?? []).slice(0, qty) : [];
    return [{
      variantId: v.id, productId: v.productId, slug: v.product.slug, name, image: isBox ? v.boxTier?.image || BOX_IMAGE : v.product.images[0]?.url ?? '',
      price: v.price, qty, stock: v.stock, total: v.price * qty, boxTokens: tokens,
    }];
  });
  const subtotal = lines.reduce((s, l) => s + l.total, 0);

  let discount = 0, freeShipping = false, couponCode = '', couponError = '';
  const code = String(input.coupon ?? '').trim().toUpperCase();
  if (code && subtotal > 0) {
    const c = await db.coupon.findUnique({ where: { code } });
    const now = new Date();
    if (!c || !c.active) couponError = 'Cupom inválido.';
    else if ((c.startsAt && c.startsAt > now) || (c.endsAt && c.endsAt < now)) couponError = 'Cupom fora do período de validade.';
    else if (c.maxUses != null && c.uses >= c.maxUses) couponError = 'Cupom esgotado.';
    else if (subtotal < c.minSubtotal) couponError = `Cupom válido a partir de ${brl(c.minSubtotal)}.`;
    else if (c.firstPurchase && input.email && (await db.order.count({ where: { status: { not: 'cancelado' }, customer: { email: input.email.trim().toLowerCase() } } })) > 0)
      couponError = 'Cupom exclusivo para a primeira compra.';
    else {
      couponCode = c.code;
      if (c.type === 'percent') discount = Math.round((subtotal * Math.min(c.value, 100)) / 100);
      else if (c.type === 'fixed') discount = Math.min(c.value, subtotal);
      else freeShipping = true;
    }
  }

  const goods = subtotal - discount;
  const options = input.cep && lines.length ? await quoteShipping(input.cep, weight, subtotal, parcelOf(parcelItems)) : [];
  const priced = options.map((o) => (freeShipping ? { ...o, price: 0 } : o));
  const selected = priced.find((o) => o.id === Number(input.shippingId)) ?? null;
  const shipping = selected?.price ?? 0;

  // Pix: percentual sobre os produtos (já com cupom), a partir do mínimo configurado.
  const pixMin = Number(settings.pixMin);
  const pixValue = goods >= pixMin && goods > 0 ? Math.round((goods * Number(settings.pixPercent)) / 100) : 0;
  const pixDiscount = input.method === 'pix' ? pixValue : 0;
  const total = goods + shipping - pixDiscount;

  return {
    lines, subtotal, discount, couponCode, couponError, freeShipping, shippingOptions: priced, shippingId: selected?.id ?? null,
    shipping, shippingMethod: selected?.name ?? '', shippingDays: selected?.days ?? 0,
    pixDiscount, pixValue, pixMissing: Math.max(0, pixMin - goods), total,
    installments: installmentOptions(total, settings), warnings,
  };
}
export type Quote = Awaited<ReturnType<typeof buildQuote>>;
