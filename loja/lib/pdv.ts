// Venda lançada pela equipe (WhatsApp, Instagram, balcão...). Gera o MESMO tipo de pedido
// da loja: baixa o estoque, entra no financeiro, na fila de NF-e e no histórico.
import { randomBytes } from 'node:crypto';
import { db } from './db';
import { CheckoutError, markPaid, moveStock, setOrderStatus } from './orders';
import { queueEmail } from './jobs';
import { parcelOf, quoteShipping, ufFromCep } from './shipping';
import { getSettings } from './settings';
import { pdvTotals } from './pdv-math';
import { brl, onlyDigits, PDV_CHANNELS, PDV_METHODS, validCpf } from './format';

export type PdvItem = { variantId: number; qty: number; price?: number };
export type PdvInput = {
  requestKey: string;
  channel: string;
  items: PdvItem[];
  customer: { id?: number | null; name: string; phone: string; email: string; cpf: string };
  delivery: 'retirada' | 'envio';
  address: { cep: string; street: string; number: string; complement: string; district: string; city: string; state: string };
  shipping: { mode: 'tabela' | 'manual'; rateId?: number | null; price: number; name: string; days: number };
  discount: number;
  discountReason: string;
  applyPix: boolean;
  payment: { method: string; installments: number; received: boolean; reference: string; fee: number };
  delivered: boolean;
  notes: string;
};

const text = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);
const cents = (v: unknown) => Math.max(0, Math.min(100_000_000, Math.round(Number(v) || 0)));

async function loadItems(items: PdvItem[]) {
  const wanted = new Map<number, { qty: number; price?: number }>();
  for (const i of (Array.isArray(items) ? items : []).slice(0, 80)) {
    const id = Number(i?.variantId), qty = Math.floor(Number(i?.qty));
    if (Number.isInteger(id) && id > 0 && qty > 0) wanted.set(id, { qty: Math.min(999, qty), price: i.price == null ? undefined : cents(i.price) });
  }
  const variants = await db.variant.findMany({ where: { id: { in: [...wanted.keys()] } }, include: { product: { include: { images: { orderBy: { position: 'asc' }, take: 1 } } } } });
  if (variants.length !== wanted.size) throw new CheckoutError('Um dos produtos não existe mais. Atualize a página.');
  return variants.map((v) => {
    const { qty, price } = wanted.get(v.id)!;
    const name = v.name === 'Único' ? v.product.name : `${v.product.name} - ${v.name}`;
    if (qty > v.stock) throw new CheckoutError(`${name}: só há ${v.stock} em estoque. Ajuste a quantidade ou dê entrada em Estoque.`);
    if (price !== undefined && price <= 0) throw new CheckoutError(`${name}: informe um preço maior que zero.`);
    return { variantId: v.id, productId: v.productId, name, image: v.product.images[0]?.url ?? '', price: price ?? v.price, listPrice: v.price, qty, weight: v.product.weightGrams * qty, weightGrams: v.product.weightGrams, heightCm: v.product.heightCm, widthCm: v.product.widthCm, lengthCm: v.product.lengthCm };
  });
}

export async function pdvShippingOptions(cep: string, items: PdvItem[]) {
  const lines = await loadItems(items);
  return quoteShipping(cep, lines.reduce((s, l) => s + l.weight, 0), lines.reduce((s, l) => s + l.price * l.qty, 0), parcelOf(lines));
}

/** Acha o cliente certo sem misturar cadastros: se o contato já pertence a outro nome, avisa. */
async function resolveCustomer(c: PdvInput['customer']) {
  const name = text(c.name, 100);
  const phone = onlyDigits(c.phone).slice(0, 13);
  const email = text(c.email, 120).toLowerCase() || null;
  const cpf = onlyDigits(c.cpf).slice(0, 11);
  if (name.length < 2) throw new CheckoutError('Informe o nome do cliente.');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new CheckoutError('E-mail inválido (ou deixe em branco).');
  if (cpf && !validCpf(cpf)) throw new CheckoutError('CPF inválido (ou deixe em branco).');

  const keys = [...(email ? [{ email }] : []), ...(cpf ? [{ cpf }] : []), ...(phone ? [{ phone }] : [])];
  if (c.id) {
    const found = await db.customer.findUnique({ where: { id: Number(c.id) } });
    if (!found) throw new CheckoutError('Cliente não encontrado. Selecione novamente.');
    const emailFree = email && !(await db.customer.findUnique({ where: { email } }));
    // Completa apenas o que estava vazio; não sobrescreve o cadastro.
    return { id: found.id, name: found.name, update: { phone: found.phone || phone, cpf: found.cpf || cpf, ...(!found.email && emailFree ? { email } : {}) }, email: found.email ?? (emailFree ? email : null) };
  }
  const match = keys.length ? await db.customer.findFirst({ where: { OR: keys } }) : null;
  if (match) {
    if (match.name.trim().toLowerCase() !== name.toLowerCase())
      throw new CheckoutError(`Já existe um cadastro com esse contato: "${match.name}". Escolha-o em "Buscar cliente" ou corrija o telefone, e-mail ou CPF.`);
    return { id: match.id, name: match.name, update: { phone: match.phone || phone, cpf: match.cpf || cpf }, email: match.email };
  }
  return { id: null, name, create: { name, phone, email, cpf }, email };
}

export async function createPdvOrder(input: PdvInput, seller: string): Promise<{ id: number; repeated: boolean }> {
  const key = text(input.requestKey, 60);
  if (key.length < 10) throw new CheckoutError('Atualize a página e tente de novo.');
  const previous = await db.pdvSubmission.findUnique({ where: { key } });
  if (previous) return { id: previous.orderId, repeated: true };

  if (!(input.channel in PDV_CHANNELS)) throw new CheckoutError('Escolha por onde a venda aconteceu.');
  const method = String(input.payment?.method);
  if (!PDV_METHODS.includes(method)) throw new CheckoutError('Escolha a forma de pagamento.');
  const lines = await loadItems(input.items);
  if (!lines.length) throw new CheckoutError('Adicione pelo menos um produto.');
  const customer = await resolveCustomer(input.customer ?? {});
  const subtotal = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const settings = await getSettings();

  const empty = { cep: '', street: '', number: '', complement: '', district: '', city: '', state: '' };
  let address = empty, shipping = 0, shippingMethod = 'Retirada / entrega em mãos', shippingDays = 0;
  if (input.delivery === 'envio') {
    const a = input.address ?? empty;
    address = { cep: onlyDigits(a.cep), street: text(a.street, 150), number: text(a.number, 20), complement: text(a.complement, 80), district: text(a.district, 80), city: text(a.city, 80), state: text(a.state, 2).toUpperCase() };
    const uf = ufFromCep(address.cep);
    if (!uf || !address.street || !address.number || !address.district || !address.city) throw new CheckoutError('Complete o endereço de entrega.');
    if (uf !== address.state) throw new CheckoutError('O estado não confere com o CEP.');
    if (input.shipping?.mode === 'tabela') {
      const option = (await quoteShipping(address.cep, lines.reduce((s, l) => s + l.weight, 0), subtotal, parcelOf(lines))).find((o) => o.id === Number(input.shipping.rateId));
      if (!option) throw new CheckoutError('Escolha uma opção de frete (ou use frete manual).');
      ({ price: shipping, name: shippingMethod, days: shippingDays } = option);
    } else {
      shipping = cents(input.shipping?.price);
      shippingMethod = text(input.shipping?.name, 40) || 'Entrega combinada';
      shippingDays = Math.max(0, Math.min(60, Math.floor(Number(input.shipping?.days) || 0)));
    }
  }

  const totals = pdvTotals({ subtotal, discount: cents(input.discount), shipping, applyPix: !!input.applyPix, method, pixPercent: Number(settings.pixPercent), pixMin: Number(settings.pixMin) });
  if (totals.total <= 0) throw new CheckoutError('O total da venda precisa ser maior que zero.');
  const received = !!input.payment?.received;
  if (input.delivered && !received) throw new CheckoutError('Para marcar como entregue, confirme o recebimento do pagamento.');
  const installments = method === 'cartao' || method === 'link' ? Math.max(1, Math.min(Number(settings.installmentsMax), Math.floor(Number(input.payment.installments) || 1))) : 1;
  const fee = Math.min(cents(input.payment?.fee), totals.total);

  // Trilha: quem lançou, por onde, e toda alteração de preço ou desconto.
  const audit = [
    `Venda lançada no PDV por ${seller} (canal: ${PDV_CHANNELS[input.channel]}).`,
    ...lines.filter((l) => l.price !== l.listPrice).map((l) => `Preço alterado em "${l.name}": de ${brl(l.listPrice)} para ${brl(l.price)} (${seller}).`),
    ...(totals.discount ? [`Desconto manual de ${brl(totals.discount)}${input.discountReason ? `: ${text(input.discountReason, 120)}` : ''} (${seller}).`] : []),
  ];

  let orderId = 0;
  try {
    const order = await db.$transaction(async (tx) => {
      const customerId = customer.id ?? (await tx.customer.create({ data: customer.create! })).id;
      if (customer.id && customer.update) await tx.customer.update({ where: { id: customer.id }, data: customer.update });
      const o = await tx.order.create({
        data: {
          code: 'DH' + Date.now().toString(36).toUpperCase().slice(-5) + randomBytes(2).toString('hex').toUpperCase(),
          accessToken: randomBytes(24).toString('hex'), customerId, channel: input.channel, createdBy: seller,
          paymentMethod: method, installments, paymentFee: fee, ...totals, shippingMethod, shippingDays,
          shipName: customer.name, ...address, notes: text(input.notes, 1000),
          items: { create: lines.map((l) => ({ variantId: l.variantId, productId: l.productId, name: l.name, image: l.image, price: l.price, qty: l.qty })) },
          events: { create: audit.map((t) => ({ text: t })) },
        },
      });
      for (const l of lines) await moveStock(tx, l.variantId, -l.qty, `Venda PDV ${o.code}`, o.id, seller);
      // Chave única: um clique duplo não gera dois pedidos (o segundo falha e a transação é desfeita).
      await tx.pdvSubmission.create({ data: { key, orderId: o.id } });
      return o;
    }, { timeout: 20000 });
    orderId = order.id;
    if (customer.email) await queueEmail(customer.email, `Recebemos seu pedido ${order.code}`, order.code);
  } catch (e) {
    const again = await db.pdvSubmission.findUnique({ where: { key } });
    if (again) return { id: again.orderId, repeated: true };
    throw e;
  }

  if (received) await markPaid(orderId, text(input.payment.reference, 80) || 'PDV', seller);
  if (input.delivered) await setOrderStatus(orderId, 'entregue', seller);
  return { id: orderId, repeated: false };
}
