// Parte da Hype Box que também roda no navegador (sem banco, sem node:crypto).
export const BOX_SLUG = 'hype-box';
export const BOX_IMAGE = '/brand/hype-box.svg';

export const BOX_COLORS: Record<string, { label: string; bg: string; dark: string }> = {
  blue: { label: 'Azul', bg: '#1e90ff', dark: '#0b5fc0' },
  sun: { label: 'Amarelo', bg: '#ffbe2e', dark: '#c98a00' },
  pink: { label: 'Rosa', bg: '#ff8fab', dark: '#d9577b' },
  mint: { label: 'Menta', bg: '#7fd8b5', dark: '#3fae85' },
  grape: { label: 'Uva', bg: '#9a6fd0', dark: '#6b3fa0' },
  tomato: { label: 'Vermelho', bg: '#ef5a33', dark: '#b8300e' },
  caramel: { label: 'Caramelo', bg: '#e8993f', dark: '#b4621c' },
};
export const colorOf = (c: string) => BOX_COLORS[c] ?? BOX_COLORS.sun;

export type QType = 'single' | 'multi' | 'text';
export const Q_TYPES: Record<QType, string> = { single: 'Escolha uma opção', multi: 'Escolha várias', text: 'Texto livre' };

export const parseOptions = (text: string) =>
  [...new Set(text.split(/\r?\n/).map((o) => o.trim()).filter(Boolean))].slice(0, 30).map((o) => o.slice(0, 80));

/** Boxes em que a pergunta aparece. Lista vazia = todas. */
export function questionTiers(q: { tierId: number | null; tierIds?: string }): number[] {
  const ids = (q.tierIds ?? '').split(',').map(Number).filter((n) => n > 0);
  return ids.length ? ids : q.tierId ? [q.tierId] : [];
}
export const appliesTo = (q: { tierId: number | null; tierIds?: string }, tierId: number | null) => { const ids = questionTiers(q); return !ids.length || (tierId != null && ids.includes(tierId)); };

/** Opção "Outros..." abre um campo para o cliente digitar. A resposta fica "Outros países: Tailândia". */
export const isOtherOption = (o: string) => /(^|\s)outr[oa]s?(\s|$)/i.test(o);

// ---------- Escolha de produtos (depois do questionário) ----------
// Classic: 100% surpresa. Plus e Ultra: o cliente escolhe a "opção" e, dentro dela, os produtos em estoque.
// Todos os produtos escolhidos fazem parte do valor da box; o que sobra vira surpresa montada pela equipe.
export type BoxMode = 'surprise' | 'plus' | 'ultra';
export const BOX_MODES: Record<BoxMode, string> = {
  surprise: 'Classic: 100% surpresa, sem escolha de produtos',
  plus: 'Plus: surpresa, ou 1 produto (até R$ 60) + refrigerante, ou 1 energético (até R$ 110)',
  ultra: 'Ultra: surpresa, ou 2 produtos (até R$ 60 cada) + refrigerante, ou 1 produto (até R$ 120, pode ser energético) + refrigerante',
};
export const modeOf = (m: string): BoxMode => (m === 'plus' || m === 'ultra' ? m : 'surprise');

/** produto = doce/snack comum (sem energético e sem refrigerante) · energetico = só energético · premium = qualquer produto, inclusive energético. */
export type PickKind = 'produto' | 'energetico' | 'premium';
export type PickSlot = { kind: PickKind; max: number; label: string };
export type PickOption = { id: string; title: string; desc: string; slots: PickSlot[]; soda: boolean };

const SURPRISE: PickOption = { id: 'surprise', title: 'Box 100% surpresa', desc: 'Você só responde o questionário. A gente monta tudo, do jeito que você gosta.', slots: [], soda: false };
export const PICK_OPTIONS: Record<'plus' | 'ultra', PickOption[]> = {
  plus: [
    SURPRISE,
    { id: 'produto', title: 'Escolher 1 produto', desc: 'Um produto de até R$ 60,00 + um refrigerante opcional. O resto é surpresa.', slots: [{ kind: 'produto', max: 6000, label: 'Seu produto (até R$ 60,00)' }], soda: true },
    { id: 'energetico', title: 'Escolher 1 energético', desc: 'Um energético de até R$ 110,00. Nesta opção não dá para escolher outro produto nem refrigerante.', slots: [{ kind: 'energetico', max: 11100, label: 'Seu energético (até R$ 110,00)' }], soda: false },
  ],
  ultra: [
    SURPRISE,
    { id: 'produtos', title: 'Escolher 2 produtos', desc: 'Até dois produtos de até R$ 60,00 cada + um refrigerante opcional. O resto é surpresa.', slots: [{ kind: 'produto', max: 6000, label: 'Primeiro produto (até R$ 60,00)' }, { kind: 'produto', max: 6000, label: 'Segundo produto (até R$ 60,00)' }], soda: true },
    { id: 'premium', title: 'Escolher 1 produto premium', desc: 'Um produto de até R$ 120,00, que pode ser um energético, + um refrigerante opcional. O resto é surpresa.', slots: [{ kind: 'premium', max: 12000, label: 'Seu produto (até R$ 120,00)' }], soda: true },
  ],
};
export const optionsOf = (mode: BoxMode): PickOption[] => (mode === 'surprise' ? [] : PICK_OPTIONS[mode]);

export type PickItem = { v: number; kind: PickKind | 'refrigerante'; name: string; price: number; image: string };
export type Picks = { option: string; items: PickItem[] };
/** Quanto da box vai para as escolhas e quanto sobra para a surpresa (centavos). Cada item conta pelo preço atual do produto. */
export function pickTotals(tierPrice: number, items: PickItem[]) {
  const chosen = items.reduce((a, i) => a + i.price, 0);
  return { chosen, surprise: Math.max(0, tierPrice - chosen) };
}
export function parsePicks(json: string): Picks | null {
  try { const v = JSON.parse(json); return v && Array.isArray(v.items) ? v : null; } catch { return null; }
}
