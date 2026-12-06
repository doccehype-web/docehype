// Hype Box Plus/Ultra: lista o que o cliente pode escolher (só o que tem em estoque) e confere a escolha no servidor.
// O navegador só manda ids de variantes; nome, preço e regras vêm daqui (o cliente não decide valores).
import type { Prisma } from '@prisma/client';
import { db } from './db';
import { BOX_SLUG, optionsOf, pickTotals, type BoxMode, type PickItem, type PickKind, type Picks } from './hypebox-shared';

const include = {
  product: { include: { categories: { select: { slug: true } }, images: { orderBy: { position: 'asc' as const }, take: 1, select: { url: true } } } },
} satisfies Prisma.VariantInclude;
type V = Prisma.VariantGetPayload<{ include: typeof include }>;

const kindOf = (v: V): 'energetico' | 'refrigerante' | 'produto' => {
  const cats = v.product.categories.map((c) => c.slug);
  if (cats.includes('energeticos')) return 'energetico';
  if (cats.includes('refrigerantes')) return 'refrigerante';
  return 'produto';
};
const nameOf = (v: V) => (v.name && v.name !== 'Único' ? `${v.product.name} (${v.name})` : v.product.name);
const toItem = (v: V, kind: PickItem['kind']): PickItem => ({ v: v.id, kind, name: nameOf(v), price: v.price, image: v.product.images[0]?.url ?? '' });

/** Pode entrar numa vaga do tipo `kind` com limite `max`? (energético só na vaga de energético ou premium; refrigerante só no campo dele) */
function fits(v: V, kind: PickKind, max: number) {
  const k = kindOf(v);
  if (k === 'refrigerante' || v.price > max || v.price <= 0) return false;
  if (kind === 'energetico') return k === 'energetico';
  if (kind === 'produto') return k === 'produto';
  return true; // premium
}

const eligible = (v: V) => v.active && v.stock > 0 && v.product.active && v.product.slug !== BOX_SLUG;

export type Choices = Record<'produto' | 'energetico' | 'premium' | 'refrigerante', PickItem[]>;

export async function listChoices(mode: BoxMode): Promise<Choices> {
  const out: Choices = { produto: [], energetico: [], premium: [], refrigerante: [] };
  if (mode === 'surprise') return out;
  const vs = await db.variant.findMany({ where: { active: true, stock: { gt: 0 }, product: { active: true, slug: { not: BOX_SLUG } } }, include, orderBy: [{ product: { name: 'asc' } }, { position: 'asc' }] });
  const slots = optionsOf(mode).flatMap((o) => o.slots);
  for (const v of vs.filter(eligible)) {
    if (kindOf(v) === 'refrigerante') { out.refrigerante.push(toItem(v, 'refrigerante')); continue; }
    for (const kind of ['produto', 'energetico', 'premium'] as const) {
      const max = Math.max(0, ...slots.filter((s) => s.kind === kind).map((s) => s.max));
      if (max && fits(v, kind, max)) out[kind].push(toItem(v, kind));
    }
  }
  return out;
}

/** Confere a escolha do cliente. `null` em picks = box 100% surpresa. */
export async function validatePicks(tier: { mode: string; price: number }, input: unknown): Promise<{ picks: Picks | null; error?: string }> {
  const mode = tier.mode === 'plus' || tier.mode === 'ultra' ? tier.mode : 'surprise';
  if (mode === 'surprise') return { picks: null };
  const raw = (input && typeof input === 'object' ? input : {}) as { option?: unknown; items?: unknown; soda?: unknown };
  const opt = optionsOf(mode).find((o) => o.id === raw.option);
  if (!opt) return { picks: null, error: 'Escolha uma das opções da box.' };
  if (opt.id === 'surprise') return { picks: { option: 'surprise', items: [] } };

  const ids = (Array.isArray(raw.items) ? raw.items : []).map(Number).filter((n) => Number.isInteger(n) && n > 0);
  const soda = Number.isInteger(Number(raw.soda)) && Number(raw.soda) > 0 ? Number(raw.soda) : 0;
  if (ids.length !== opt.slots.length) return { picks: null, error: opt.slots.length === 1 ? 'Escolha o seu produto (ou volte e escolha a box 100% surpresa).' : `Escolha os ${opt.slots.length} produtos (ou volte e escolha a box 100% surpresa).` };
  if (new Set([...ids, ...(soda ? [soda] : [])]).size !== ids.length + (soda ? 1 : 0)) return { picks: null, error: 'Escolha produtos diferentes.' };
  if (soda && !opt.soda) return { picks: null, error: 'Esta opção não inclui refrigerante.' };

  const found = await db.variant.findMany({ where: { id: { in: [...ids, ...(soda ? [soda] : [])] } }, include });
  const byId = new Map(found.map((v) => [v.id, v]));
  const items: PickItem[] = [];
  for (const [i, slot] of opt.slots.entries()) {
    const v = byId.get(ids[i]);
    if (!v || !eligible(v) || !fits(v, slot.kind, slot.max)) return { picks: null, error: 'Um dos produtos escolhidos não está mais disponível. Escolha de novo.' };
    items.push(toItem(v, slot.kind));
  }
  if (soda) {
    const v = byId.get(soda);
    if (!v || !eligible(v) || kindOf(v) !== 'refrigerante') return { picks: null, error: 'O refrigerante escolhido não está mais disponível. Escolha de novo.' };
    items.push(toItem(v, 'refrigerante'));
  }
  if (pickTotals(tier.price, items).chosen > tier.price) return { picks: null, error: 'As escolhas passam do valor da box.' };
  return { picks: { option: opt.id, items } };
}
