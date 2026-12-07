import { clientIp, getCustomer, rateLimit } from '@/lib/auth';
import { CheckoutError, createOrder } from '@/lib/orders';
import { expireUnpaidOrders } from '@/lib/expiry';
import { getSettings } from '@/lib/settings';
import { PICKUP_ID, ufFromCep } from '@/lib/shipping';
import { createCheckout, getOrCreatePix, mpConfigured } from '@/lib/mercadopago';
import { onlyDigits, validCpf } from '@/lib/format';
import { markOrdered } from '@/lib/carts';

const t = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);
const fail = (error: string, status = 400) => Response.json({ error }, { status });

export async function POST(req: Request) {
  // Exigir JSON obriga preflight em chamadas de outros sites (proteção CSRF).
  if (!req.headers.get('content-type')?.includes('application/json')) return fail('Formato inválido.', 415);
  if (!(await rateLimit(`checkout:${await clientIp()}`, 10, 600))) return fail('Muitas tentativas. Aguarde alguns minutos.', 429);
  const b = await req.json().catch(() => null);
  if (!b) return fail('Requisição inválida.');

  const c = b.customer ?? {}, a = b.address ?? {};
  const customer = { name: t(c.name, 100), email: t(c.email, 120).toLowerCase(), phone: onlyDigits(c.phone).slice(0, 11), cpf: onlyDigits(c.cpf), acceptsNews: !!c.acceptsNews };
  const address = { cep: onlyDigits(a.cep), street: t(a.street, 150), number: t(a.number, 20), complement: t(a.complement, 80), district: t(a.district, 80), city: t(a.city, 80), state: t(a.state, 2).toUpperCase() };

  if (customer.name.split(/\s+/).length < 2) return fail('Informe nome e sobrenome.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(customer.email)) return fail('E-mail inválido.');
  if (customer.phone.length < 10) return fail('Telefone com DDD é obrigatório.');
  if (!validCpf(customer.cpf)) return fail('CPF inválido.');
  const uf = ufFromCep(address.cep);
  // Retirada no local: só o CEP é obrigatório. Os demais campos (se o ViaCEP não preencheu) recebem valores neutros,
  // para o pedido e a nota fiscal terem sempre um endereço completo.
  if (uf && Number(b.shippingId) === PICKUP_ID) {
    address.state = uf;
    address.street ||= 'Retirada no local';
    address.number ||= 'S/N';
    address.district ||= 'Centro';
    address.city ||= 'Itapira';
  }
  if (!uf || !address.street || !address.number || !address.district || !address.city) return fail('Complete o endereço de entrega.');
  if (uf !== address.state) return fail('O estado não confere com o CEP.');
  if (!b.consent) return fail('É preciso aceitar os termos e a política de privacidade.');
  const settings = await getSettings();
  // A loja aceita só Pix e Mercado Pago (chave interna "cartao").
  const methods = ['pix', 'cartao'];
  if (!methods.includes(b.method)) return fail('Escolha a forma de pagamento.');

  const logged = await getCustomer();
  await expireUnpaidOrders();
  try {
    const order = await createOrder(
      { items: b.items, coupon: t(b.coupon, 40), shippingId: Number(b.shippingId), method: b.method, installments: Number(b.installments) || 1, customer, address },
      logged?.email ? { id: logged.id, email: logged.email } : undefined,
    );
    await markOrdered(b.cartToken, customer.email, order.code).catch((e) => console.error('[checkout] carrinho:', (e as Error).message));
    // Com o Mercado Pago configurado, o cliente já sai daqui para pagar. Se a cobrança falhar, o pedido existe e a página dele tem "Pagar agora".
    let pay = '';
    if (await mpConfigured()) {
      try {
        // Pix: gera o QR Code aqui mesmo (a página do pedido mostra). Cartão: vai para a página do Mercado Pago.
        if (b.method === 'pix') await getOrCreatePix(order.id);
        else pay = (await createCheckout(order.id)).url;
      } catch (e) { console.error('[checkout] mercado pago:', (e as Error).message); }
    }
    return Response.json({ code: order.code, token: order.accessToken, ...(pay ? { pay } : {}) });
  } catch (e) {
    if (e instanceof CheckoutError) return fail(e.message, 409);
    console.error('[checkout]', e);
    return fail('Não conseguimos fechar o pedido. Tente novamente.', 500);
  }
}
