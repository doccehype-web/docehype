// Máscaras de digitação (só aparência: o servidor sempre guarda apenas os números).
// Sem dependências, então vale para o servidor e para as telas.
const d = (v: unknown) => String(v ?? '').replace(/\D/g, '');

/** (19) 99957-7065 · fixo: (19) 3333-4444. Aceita colar com +55. */
export function maskPhone(v: unknown) {
  let n = d(v);
  if (n.length > 11 && n.startsWith('55')) n = n.slice(2);
  n = n.slice(0, 11);
  if (n.length === 0) return '';
  if (n.length <= 2) return `(${n}`;
  if (n.length <= 6) return `(${n.slice(0, 2)}) ${n.slice(2)}`;
  if (n.length <= 10) return `(${n.slice(0, 2)}) ${n.slice(2, 6)}-${n.slice(6)}`;
  return `(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}`;
}

/** 123.456.789-09 */
export function maskCpf(v: unknown) {
  const n = d(v).slice(0, 11);
  return n.replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1-$2');
}

/** 00.000.000/0000-00 */
export function maskCnpj(v: unknown) {
  const n = d(v).slice(0, 14);
  return n.replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d)/, '$1-$2');
}

/** 13000-000 */
export const maskCep = (v: unknown) => d(v).slice(0, 8).replace(/^(\d{5})(\d)/, '$1-$2');

export const MASKS = { phone: maskPhone, cpf: maskCpf, cnpj: maskCnpj, cep: maskCep } as const;
export type MaskKind = keyof typeof MASKS;
