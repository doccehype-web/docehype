// Hype Box: caixa-surpresa. O cliente escolhe o tamanho, responde um questionário e paga normalmente.
// Cada tamanho é uma Variant do produto técnico "hype-box" (inativo na vitrine): preço, estoque,
// frete e pagamento funcionam como em qualquer produto. O questionário vira uma BoxResponse presa ao pedido.
import { randomBytes } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { db } from './db';

export * from './hypebox-shared';
import { BOX_SLUG, isOtherOption, modeOf, parseOptions, questionTiers, type QType } from './hypebox-shared';

/** Tamanhos sugeridos (valores em centavos). */
export const DEFAULT_TIERS = [
  { name: 'Classic', price: 15000, mode: 'surprise', color: 'blue', image: '/brand/hype-box-azul.webp', tagline: '100% surpresa', includes: 'cerca de 12 itens', weightGrams: 1500, description: 'Uma amostra bem montada do melhor dos doces, snacks e bebidas importados. Ideal pra provar sem medo.' },
  { name: 'Plus', price: 25000, mode: 'plus', color: 'pink', image: '/brand/hype-box-rosa.webp', tagline: 'Surpresa com alguns itens escolhidos por você', includes: 'cerca de 20 itens', weightGrams: 2500, description: 'Mais variedade, mais raridades e itens maiores. Mistura clássicos com achados difíceis de encontrar.' },
  { name: 'Ultra', price: 40000, mode: 'ultra', color: 'grape', image: '/brand/hype-box-roxa.webp', tagline: 'Mais itens, mais escolhas, mais surpresas', includes: 'cerca de 32 itens', weightGrams: 4000, description: 'A experiência completa: edições limitadas, os virais do momento e muitas surpresas de vários países.' },
];

export const DEFAULT_QUESTIONS: { title: string; hint: string; type: QType; options: string; required: boolean }[] = [
  { title: 'Pra quem é essa Hype Box?', hint: '', type: 'single', required: true, options: 'Pra mim mesmo(a)\nPra dar de presente\nPra dividir com a família\nPra galera do trabalho' },
  { title: 'Você é mais time doce ou salgado?', hint: '', type: 'single', required: true, options: 'Doce\nSalgado\nOs dois!' },
  { title: 'Quais doces te dão água na boca?', hint: 'Marque quantos quiser.', type: 'multi', required: true, options: 'Chocolate\nGomas e balas\nAzedinhos\nBiscoitos recheados\nChicletes\nMarshmallow e cremosos\nTortinhas e Pop-Tarts' },
  { title: 'E o chocolate, qual é o seu?', hint: '', type: 'single', required: true, options: 'Ao leite\nBranco\nAmargo\nCom amendoim\nCom avelã\nNão curto chocolate' },
  { title: 'Quais bebidas você quer provar?', hint: 'Marque quantas quiser.', type: 'multi', required: true, options: 'Energéticos importados\nRefrigerantes de sabores raros\nCafé gelado\nBebidas asiáticas\nNenhuma bebida, obrigado(a)' },
  { title: 'De onde você quer provar?', hint: 'Marque quantos países quiser.', type: 'multi', required: true, options: 'Japão\nCoreia do Sul\nEstados Unidos\nEuropa\nSurpreenda-me!' },
  { title: 'Que texturas você prefere?', hint: 'Marque quantas quiser.', type: 'multi', required: false, options: 'Crocante\nMacio\nMastigável\nCremoso\nQue estoura na boca' },
  { title: 'O que você NÃO gosta?', hint: 'A gente evita na hora de montar.', type: 'multi', required: false, options: 'Coco\nAmendoim\nMenta\nCafé\nCítricos (limão, laranja)\nPicante\nNada, eu como de tudo' },
  { title: 'Tem alguma alergia ou restrição?', hint: 'Ex.: lactose, glúten, amendoim. Escreva à vontade.', type: 'text', required: false, options: '' },
  { title: 'Quão aventureiro(a) você é?', hint: '', type: 'single', required: true, options: 'Cauteloso(a): prefiro sabores conhecidos\nCurioso(a): gosto de novidades\nTopo tudo! Quanto mais esquisito, melhor' },
  { title: 'Quer deixar um recado pra quem vai montar?', hint: 'Opcional. Conta o que você ama ou o que quer muito provar.', type: 'text', required: false, options: '' },
];

// ---------- vitrine ----------
export async function getBoxStorefront() {
  const [tiers, questions] = await Promise.all([
    db.boxTier.findMany({ where: { active: true, variant: { active: true } }, include: { variant: true }, orderBy: [{ position: 'asc' }, { id: 'asc' }] }),
    db.boxQuestion.findMany({ where: { active: true }, orderBy: [{ position: 'asc' }, { id: 'asc' }] }),
  ]);
  return {
    tiers: tiers.map((t) => ({ id: t.id, variantId: t.variantId, name: t.name, mode: modeOf(t.mode), tagline: t.tagline, description: t.description, includes: t.includes, color: t.color, image: t.image, price: t.variant.price, stock: t.variant.stock })),
    questions: questions.map((q) => ({ id: q.id, tierIds: questionTiers(q), title: q.title, hint: q.hint, type: q.type as QType, required: q.required, options: parseOptions(q.options) })),
  };
}
export type BoxTierView = Awaited<ReturnType<typeof getBoxStorefront>>['tiers'][number];
export type BoxQuestionView = Awaited<ReturnType<typeof getBoxStorefront>>['questions'][number];

// ---------- produto técnico ----------
export async function ensureContainerProduct(tx: Prisma.TransactionClient) {
  const found = await tx.product.findUnique({ where: { slug: BOX_SLUG } });
  if (found) {
    if (found.active) await tx.product.update({ where: { id: found.id }, data: { active: false } });
    return found.id;
  }
  const p = await tx.product.create({
    data: { slug: BOX_SLUG, name: 'Hype Box', brand: 'Doce Hype', tagline: 'Caixa-surpresa montada pra você', description: 'Caixa-surpresa montada a partir do questionário respondido pelo cliente.', active: false, weightGrams: 1500, heightCm: 20, widthCm: 30, lengthCm: 30 },
  });
  return p.id;
}

// ---------- respostas ----------
export type Answer = { q: number; title: string; type: QType; a: string[] };
type QuestionRow = { id: number; title: string; type: string; options: string; required: boolean };

/** Confere as respostas contra as perguntas ativas. Só passam opções que existem de verdade. */
export function validateAnswers(questions: QuestionRow[], input: unknown): { answers: Answer[]; error?: string } {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const answers: Answer[] = [];
  for (const q of questions) {
    const value = raw[String(q.id)];
    const list = (Array.isArray(value) ? value : typeof value === 'string' ? [value] : []).map((v) => String(v).trim()).filter(Boolean);
    const type = (['single', 'multi', 'text'].includes(q.type) ? q.type : 'single') as QType;
    let a: string[];
    if (type === 'text') a = list.slice(0, 1).map((t) => t.slice(0, 400));
    else {
      const allowed = new Set(parseOptions(q.options));
      const others = [...allowed].filter(isOtherOption);
      a = [...new Set(list)].map((v) => v.slice(0, 200)).filter((v) => allowed.has(v) || others.some((o) => v.startsWith(`${o}: `)));
      if (type === 'single') a = a.slice(0, 1);
    }
    if (q.required && !a.length) return { answers, error: `Responda: ${q.title}` };
    if (a.length) answers.push({ q: q.id, title: q.title, type, a });
  }
  return { answers };
}

export const newToken = () => randomBytes(24).toString('hex');

export function parseAnswers(json: string): Answer[] {
  try { const v = JSON.parse(json); return Array.isArray(v) ? v : []; } catch { return []; }
}

/** Preferências somadas de todas as respostas: o que as pessoas mais curtem, por pergunta. */
export function summarize(responses: { answers: string }[]) {
  const byQ = new Map<string, { title: string; type: QType; total: number; counts: Map<string, number>; texts: string[] }>();
  for (const r of responses) {
    for (const a of parseAnswers(r.answers)) {
      const s = byQ.get(a.title) ?? { title: a.title, type: a.type, total: 0, counts: new Map<string, number>(), texts: [] as string[] };
      s.total++;
      if (a.type === 'text') s.texts.push(a.a[0]);
      else for (const raw of a.a) {
        // "Outros países: Tailândia" conta junto com "Outros países" (o texto digitado aparece na resposta de cada pessoa).
        const cut = raw.indexOf(': '), o = cut > 0 && isOtherOption(raw.slice(0, cut)) ? raw.slice(0, cut) : raw;
        s.counts.set(o, (s.counts.get(o) ?? 0) + 1);
      }
      byQ.set(a.title, s);
    }
  }
  return [...byQ.values()].map((s) => ({ title: s.title, type: s.type, total: s.total, texts: s.texts.slice(-8).reverse(), options: [...s.counts].sort((a, b) => b[1] - a[1]).map(([option, n]) => ({ option, n })) }));
}
