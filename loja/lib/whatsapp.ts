import { brl, PAYMENT_METHOD } from './format';

export function whatsappLink(phone: string, text?: string) {
  const digits = phone.replace(/\D/g, '');
  const number = digits.length <= 11 ? `55${digits}` : digits;
  return `https://wa.me/${number}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

type OrderForSummary = {
  code: string; accessToken: string; shipName: string; discount: number; pixDiscount: number; shipping: number; total: number;
  shippingMethod: string; paymentMethod: string; paymentStatus: string; status: string; installments: number; trackingCode: string; cep: string;
  items: { qty: number; name: string; price: number }[];
};

/** Resumo do pedido pronto para mandar ao cliente. O link só entra quando a loja está publicada. */
export function whatsappSummary(o: OrderForSummary) {
  const site = process.env.SITE_URL ?? '';
  return [
    `Oi, ${o.shipName.split(' ')[0]}! Aqui é da Doce Hype 🍫`,
    `${o.status === 'cancelado' ? 'Pedido cancelado' : 'Seu pedido'} ${o.code}:`,
    ...o.items.map((i) => `• ${i.qty}x ${i.name}: ${brl(i.price * i.qty)}`),
    o.discount + o.pixDiscount > 0 ? `Desconto: -${brl(o.discount + o.pixDiscount)}` : '',
    o.cep ? `Frete (${o.shippingMethod}): ${o.shipping ? brl(o.shipping) : 'grátis'}` : 'Retirada / entrega em mãos',
    `*Total: ${brl(o.total)}*`,
    `Pagamento: ${PAYMENT_METHOD[o.paymentMethod]}${o.installments > 1 ? ` em ${o.installments}x` : ''} (${o.paymentStatus === 'aprovado' ? 'recebido ✅' : o.paymentStatus === 'estornado' ? 'estornado' : 'aguardando'})`,
    o.trackingCode ? `Rastreio: ${o.trackingCode}` : '',
    site.startsWith('https://') ? `Acompanhe: ${site.replace(/\/$/, '')}/pedido/${o.code}?t=${o.accessToken}` : '',
    'Obrigado pela compra!',
  ].filter(Boolean).join('\n');
}
