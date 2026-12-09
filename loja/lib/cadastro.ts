// Regras de cadastro usadas no painel: dados que a NF-e e o controle de estoque exigem.
// Sem acesso ao banco, então serve tanto para o servidor quanto para a tela.
import { onlyDigits, validCpf } from './format';

/** Nome e sobrenome: é o que a nota fiscal precisa. */
export const fullName = (v: string) => v.trim().split(/\s+/).filter((w) => w.length >= 2).length >= 2;

/** O que falta no cadastro do cliente do site (nome completo, WhatsApp e CPF). Vazio = completo. */
export function profileGaps(c: { name: string; phone: string; cpf: string }) {
  const gaps: string[] = [];
  if (!fullName(c.name)) gaps.push('nome completo');
  if (onlyDigits(c.phone).length < 10) gaps.push('WhatsApp com DDD');
  if (!validCpf(c.cpf)) gaps.push('CPF');
  return gaps;
}

/** Endereço de volta depois do login/cadastro: só caminhos do próprio site. */
export const safeReturn = (v: unknown, fallback = '/conta') => { const s = String(v ?? ''); return /^\/(?![\/\\])[\w\-\/]{0,80}$/.test(s) ? s : fallback; };

export const TAX_ORIGINS: [string, string][] = [
  ['', 'Usar a origem padrão (Integrações → Bling)'],
  ['0', '0 · Nacional'],
  ['1', '1 · Estrangeira, importação direta'],
  ['2', '2 · Estrangeira, adquirida no mercado interno'],
  ['3', '3 · Nacional, com conteúdo importado acima de 40%'],
  ['4', '4 · Nacional, processos produtivos básicos'],
  ['5', '5 · Nacional, com conteúdo importado até 40%'],
  ['6', '6 · Estrangeira, importação direta, sem similar nacional'],
  ['7', '7 · Estrangeira, mercado interno, sem similar nacional'],
  ['8', '8 · Nacional, com conteúdo importado acima de 70%'],
];
export const UNITS = ['UN', 'CX', 'PCT', 'FD', 'DZ', 'KG', 'L'];

export const IE_INDICATORS: [string, string][] = [
  ['9', 'Não contribuinte do ICMS'],
  ['1', 'Contribuinte do ICMS (tem inscrição estadual)'],
  ['2', 'Contribuinte isento'],
];

export function validCnpj(v: string) {
  const d = onlyDigits(v);
  if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false;
  const dig = (len: number) => {
    const w = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const sum = w.reduce((a, x, i) => a + x * Number(d[i]), 0) % 11;
    return sum < 2 ? 0 : 11 - sum;
  };
  return dig(12) === Number(d[12]) && dig(13) === Number(d[13]);
}

/** EAN/GTIN: 8, 12, 13 ou 14 dígitos com dígito verificador correto. */
export function validGtin(v: string) {
  const d = onlyDigits(v);
  if (![8, 12, 13, 14].includes(d.length)) return false;
  const body = d.slice(0, -1).split('').reverse();
  const sum = body.reduce((a, x, i) => a + Number(x) * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === Number(d[d.length - 1]);
}

export const normOrigin = (v: unknown) => (/^[0-8]$/.test(String(v ?? '').trim()) ? String(v).trim() : '');

/** O que falta no cadastro para emitir NF-e sem recusa. `missing` impede; `warnings` só atrapalha o controle. */
export function fiscalGaps(
  p: { ncm: string; taxOrigin: string; unit: string; weightGrams: number },
  variants: { sku: string; gtin: string }[],
  defaultOrigin = '',
) {
  const missing: string[] = [];
  const warnings: string[] = [];
  if (onlyDigits(p.ncm).length !== 8) missing.push('NCM (8 dígitos)');
  if (!normOrigin(p.taxOrigin) && !normOrigin(defaultOrigin)) missing.push('origem fiscal');
  if (!p.unit) missing.push('unidade');
  if (!(p.weightGrams > 0)) missing.push('peso');
  if (variants.some((v) => !v.sku.trim())) warnings.push('SKU em branco (o sistema usa DH + número)');
  if (variants.some((v) => !v.gtin)) warnings.push('sem EAN/GTIN (a nota sai "SEM GTIN")');
  return { missing, warnings };
}
