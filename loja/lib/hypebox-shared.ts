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
