export const brl = (cents: number) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** "29,90" | "29.90" | "1.234,56" -> centavos */
export function toCents(v: unknown): number {
  let s = String(v ?? '').replace(/[^\d.,-]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}
export const centsInput = (c: number | null | undefined) => (c == null ? '' : (c / 100).toFixed(2).replace('.', ','));
export const slugify = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 90);
export const dateBR = (d: Date) => d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
export const dateTimeBR = (d: Date) => d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });
export const onlyDigits = (s: unknown) => String(s ?? '').replace(/\D/g, '');

export function validCpf(v: string) {
  const d = onlyDigits(v);
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
  const dig = (n: number) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i);
    return ((s * 10) % 11) % 10;
  };
  return dig(9) === Number(d[9]) && dig(10) === Number(d[10]);
}

export const ORDER_STATUS: Record<string, string> = {
  aguardando_pagamento: 'Aguardando pagamento', pago: 'Pago', separando: 'Separando', enviado: 'Enviado', entregue: 'Entregue', cancelado: 'Cancelado',
};
export const PAYMENT_METHOD: Record<string, string> = { pix: 'Pix', cartao: 'Mercado Pago / cartão', debito: 'Cartão de débito', dinheiro: 'Dinheiro', link: 'Link de pagamento', transferencia: 'Transferência', boleto: 'Boleto' };
export const PDV_METHODS = ['pix', 'dinheiro', 'cartao', 'debito', 'link', 'transferencia'];
export const PDV_CHANNELS: Record<string, string> = { whatsapp: 'WhatsApp', instagram: 'Instagram', balcao: 'Balcão / presencial', telefone: 'Telefone', outro: 'Outro' };
export const CHANNELS: Record<string, string> = { site: 'Site', ...PDV_CHANNELS };
export const NFE_STATUS: Record<string, string> = {
  nao_emitida: 'Não emitida', na_fila: 'Na fila', aguardando_integracao: 'Aguardando integração Bling', emitida: 'Emitida', erro: 'Erro',
};
