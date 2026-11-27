// Conta do PDV, usada na tela (prévia) e no servidor (valor que vale).
export type PdvAmounts = { subtotal: number; discount: number; pixDiscount: number; shipping: number; total: number };

export function pdvTotals(o: { subtotal: number; discount: number; shipping: number; applyPix: boolean; method: string; pixPercent: number; pixMin: number }): PdvAmounts {
  const discount = Math.min(Math.max(0, o.discount), o.subtotal);
  const goods = o.subtotal - discount;
  const pixDiscount = o.applyPix && o.method === 'pix' && goods > 0 && goods >= o.pixMin ? Math.round((goods * o.pixPercent) / 100) : 0;
  const shipping = Math.max(0, o.shipping);
  return { subtotal: o.subtotal, discount, pixDiscount, shipping, total: goods - pixDiscount + shipping };
}
