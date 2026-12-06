// Quiz "Descubra seu Hype" (casas). Cada resposta pode somar pontos para VÁRIAS casas (ex.: 1 para a Casa A, 3 para a B);
// vence a casa com mais pontos. Sem pesos salvos, a resposta vale 1 ponto para a casa dela (modelo antigo).
// O cálculo é SEMPRE feito no servidor, a partir dos ids das respostas (o navegador não decide o resultado).
import { db } from './db';

export type QuizScore = { profileId: number; points: number };
/** Pontos por resposta: { [idDaResposta]: { [idDaCasa]: pontos } }. Fica na configuração `quizWeights` (JSON). */
export type QuizWeights = Record<string, Record<string, number>>;
export const MAX_POINTS = 9;

export function parseWeights(json: string | undefined): QuizWeights {
  try {
    const raw = JSON.parse(json || '{}');
    const out: QuizWeights = {};
    for (const [a, row] of Object.entries(raw as Record<string, Record<string, unknown>>)) {
      const clean: Record<string, number> = {};
      for (const [p, v] of Object.entries(row ?? {})) {
        const n = Math.floor(Number(v));
        if (Number.isFinite(n) && n > 0) clean[p] = Math.min(n, MAX_POINTS);
      }
      if (Object.keys(clean).length) out[a] = clean;
    }
    return out;
  } catch { return {}; }
}

/** Pontos de uma resposta: os pesos salvos ou, se não houver, 1 ponto para a casa antiga dela. */
export function pointsOf(a: { id: number; profileId: number | null }, w: QuizWeights): Record<number, number> {
  const row = w[String(a.id)];
  if (row) return Object.fromEntries(Object.entries(row).map(([p, n]) => [Number(p), n]));
  return a.profileId ? { [a.profileId]: 1 } : {};
}

/** Soma os pontos e devolve a casa vencedora (só entre as casas em `order`). Empate: a que aparece primeiro na ordem do painel. */
export function pickWinner(picked: Record<number, number>[], order: number[]): { winner: number | null; scores: QuizScore[] } {
  const pts = new Map<number, number>();
  for (const row of picked) for (const [p, n] of Object.entries(row)) if (order.includes(Number(p))) pts.set(Number(p), (pts.get(Number(p)) ?? 0) + n);
  const scores = [...pts.entries()].map(([profileId, points]) => ({ profileId, points }));
  scores.sort((a, b) => b.points - a.points || order.indexOf(a.profileId) - order.indexOf(b.profileId));
  return { winner: scores[0]?.profileId ?? null, scores };
}

/** O quiz só aparece na loja quando há pelo menos 2 casas e 1 pergunta ativa com respostas ligadas a casas. */
export async function quizReady() {
  const [profiles, questions] = await Promise.all([
    db.quizProfile.count({ where: { active: true } }),
    db.quizQuestion.count({ where: { active: true, answers: { some: { profileId: { not: null } } } } }),
  ]);
  return profiles >= 2 && questions >= 1;
}

export async function getQuiz() {
  const [profiles, questions] = await Promise.all([
    db.quizProfile.findMany({ where: { active: true }, orderBy: [{ position: 'asc' }, { id: 'asc' }] }),
    db.quizQuestion.findMany({
      where: { active: true }, orderBy: [{ position: 'asc' }, { id: 'asc' }],
      include: { answers: { orderBy: [{ position: 'asc' }, { id: 'asc' }] } },
    }),
  ]);
  // Pergunta digitada (kind = text) não tem respostas prontas e não vale pontos.
  return { profiles, questions: questions.filter((q) => q.kind === 'text' || q.answers.length >= 2) };
}

/** Quantas pessoas estão em cada casa (uma por resultado salvo). Casa apagada continua aparecendo pelo nome que tinha. */
export async function quizStats() {
  const [profiles, grouped] = await Promise.all([
    db.quizProfile.findMany({ orderBy: [{ position: 'asc' }, { id: 'asc' }] }),
    db.quizResult.groupBy({ by: ['profileId', 'profileName'], _count: { _all: true } }),
  ]);
  const rows = new Map<string, { key: string; name: string; emoji: string; color: string; n: number }>();
  for (const p of profiles) rows.set(`p${p.id}`, { key: `p${p.id}`, name: p.name, emoji: p.emoji, color: p.color, n: 0 });
  for (const g of grouped) {
    const key = g.profileId && rows.has(`p${g.profileId}`) ? `p${g.profileId}` : `x${g.profileName}`;
    const row = rows.get(key) ?? { key, name: `${g.profileName} (casa removida)`, emoji: '', color: 'gray', n: 0 };
    row.n += g._count._all;
    rows.set(key, row);
  }
  const list = [...rows.values()];
  const total = list.reduce((a, r) => a + r.n, 0);
  return { total, rows: list.map((r) => ({ ...r, pct: total ? (r.n / total) * 100 : 0 })).sort((a, b) => b.n - a.n) };
}

// Modelo pronto: 4 casas originais (sem nomes de marcas ou obras de terceiros) e 6 perguntas.
export const DEFAULT_PROFILES = [
  { slug: 'casa-cacau', name: 'Casa Cacau', emoji: '🍫', color: 'caramel', tagline: 'Quem ama chocolate de verdade', description: 'Você é do time do chocolate: cremoso, recheado, de preferência importado. Para você, sobremesa não é opcional e a gaveta de doces nunca pode ficar vazia.' },
  { slug: 'casa-neon', name: 'Casa Neon', emoji: '🌈', color: 'pink', tagline: 'Quem vive pelo azedinho e pelo colorido', description: 'Você curte sabores ousados: balas azedas, gomas em formatos esquisitos, doces que estouram, brilham ou mudam de cor. Se viralizou, você já provou.' },
  { slug: 'casa-crocante', name: 'Casa Crocante', emoji: '🥨', color: 'sun', tagline: 'Quem não larga um snack', description: 'Biscoitos, salgadinhos e petiscos de outros países são a sua praia. Você quer barulho de crocância, sabores diferentes e aquele pacote que só existe lá fora.' },
  { slug: 'casa-gelada', name: 'Casa Gelada', emoji: '🥤', color: 'blue', tagline: 'Quem não dispensa uma bebida importada', description: 'Refrigerantes raros, sabores que ninguém esperava e latinhas coloridas: a sua mesa tem sempre uma bebida diferente e bem gelada.' },
];
export const DEFAULT_QUESTIONS: { title: string; answers: [string, string, number][] }[] = [
  { title: 'Chegou uma caixa surpresa na sua casa. O que você mais quer que tenha dentro?', answers: [['Chocolate recheado', '🍫', 0], ['Balas e gomas coloridas', '🌈', 1], ['Biscoito ou salgadinho', '🥨', 2], ['Uma bebida diferente', '🥤', 3]] },
  { title: 'Sexta à noite, qual é o seu plano?', answers: [['Filme e sobremesa caprichada', '🍿', 0], ['Maratonar um viral da internet', '📱', 1], ['Beliscar enquanto joga ou conversa', '🎮', 2], ['Sair com os amigos e um gelado na mão', '🧊', 3]] },
  { title: 'Qual sabor combina mais com você?', answers: [['Doce e cremoso', '🍫', 0], ['Azedinho que faz careta', '🍋', 1], ['Salgado e crocante', '🧂', 2], ['Gelado e refrescante', '🍓', 3]] },
  { title: 'Como você escolhe o que provar?', answers: [['Pelo que parece mais gostoso', '😋', 0], ['Pelo que tá bombando nas redes', '🔥', 1], ['Pelo país de origem, quanto mais longe melhor', '🌏', 2], ['Pela cor da embalagem', '🎨', 3]] },
  { title: 'Seu presente ideal para um amigo seria…', answers: [['Uma caixa de chocolates finos', '🎁', 0], ['Um kit de doces malucos', '🤪', 1], ['Uma cesta de petiscos do mundo', '🧺', 2], ['Um fardo de refrigerantes raros', '🥫', 3]] },
  { title: 'O que não pode faltar na sua despensa?', answers: [['Barras de chocolate', '🍫', 0], ['Pacotes de bala azeda', '🍬', 1], ['Pacotes de biscoito', '🍪', 2], ['Latinhas geladas', '🥤', 3]] },
];

export const QUIZ_COLORS = ['blue', 'sun', 'pink', 'mint', 'grape', 'tomato', 'caramel'] as const;
