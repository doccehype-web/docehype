'use server';
// Painel: Hype no Cinema (filmes, cenas, produtos) e Quiz "Descubra sua casa" (casas, perguntas, respostas, textos).
// Todas as ações começam com requireAdmin().
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { audit } from '@/lib/audit';
import { slugify } from '@/lib/format';
import { isFile, saveImage } from '@/lib/uploads';
import { DEFAULT_SETTINGS } from '@/lib/settings';
import { KINDS, videoEmbed } from '@/lib/cinema';
import { DEFAULT_PROFILES, DEFAULT_QUESTIONS, MAX_POINTS, QUIZ_COLORS, parseWeights, type QuizWeights } from '@/lib/quiz';

const s = (f: FormData, k: string, max = 300) => String(f.get(k) ?? '').trim().slice(0, max);
const int = (f: FormData, k: string) => { const v = Number(s(f, k, 12).replace(',', '.')); return Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0; };
const on = (f: FormData, k: string) => !!f.get(k);
const need = (cond: unknown, msg: string) => { if (!cond) throw new Error(msg); };

function back(path: string, msg: string, type: 'ok' | 'erro' = 'ok'): never {
  revalidatePath('/', 'layout');
  const [p, hash] = path.split('#');
  redirect(`${p}${p.includes('?') ? '&' : '?'}${type}=${encodeURIComponent(msg)}${hash ? `#${hash}` : ''}`);
}
/** `fn` pode devolver outro caminho (ex.: a página do item recém-criado). */
async function run(path: string, ok: string, fn: () => Promise<unknown>): Promise<never> {
  let error = '', to = path;
  try { const r = await fn(); if (typeof r === 'string' && r) to = r; } catch (e) {
    const err = e as { code?: string; message?: string };
    console.error('[extras-admin]', e);
    error = err.code === 'P2002' ? 'Já existe um registro com esse nome/identificador.' : err.code ? 'Não foi possível salvar.' : err.message || 'Erro inesperado.';
  }
  back(error ? path : to, error || ok, error ? 'erro' : 'ok');
}

async function uniqueSlug(model: 'movie' | 'quizProfile', base: string, selfId = 0) {
  const root = slugify(base) || 'item';
  for (let i = 1; i < 50; i++) {
    const slug = i === 1 ? root : `${root}-${i}`;
    const hit = await (model === 'movie' ? db.movie.findUnique({ where: { slug } }) : db.quizProfile.findUnique({ where: { slug } }));
    if (!hit || hit.id === selfId) return slug;
  }
  return `${root}-${Date.now()}`;
}
/** Só ids de produtos que existem. */
async function productIds(f: FormData) {
  const ids = [...new Set(f.getAll('productIds').map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 200);
  return ids.length ? (await db.product.findMany({ where: { id: { in: ids } }, select: { id: true } })).map((p) => ({ id: p.id })) : [];
}
async function putSettings(values: Record<string, string>) {
  await db.$transaction(Object.entries(values).map(([key, value]) => db.setting.upsert({ where: { key }, create: { key, value }, update: { value } })));
}
async function image(f: FormData, field: string, width: number, removeField: string) {
  const file = f.get(field);
  if (isFile(file)) return saveImage(file, 'banners', width);
  return on(f, removeField) ? '' : undefined;
}

// ================= Hype no Cinema =================
export async function saveCinemaTexts(f: FormData) {
  const me = await requireAdmin();
  await run('/admin/cinema', 'Textos da aba salvos.', async () => {
    const banner = await image(f, 'bannerFile', 1600, 'removeBanner');
    await putSettings({
      ...(banner !== undefined ? { cinemaBanner: banner } : {}),
      cinemaBannerOverlay: on(f, 'bannerOverlay') ? '1' : '0',
      cinemaBannerTitle: s(f, 'cinemaBannerTitle', 60) || DEFAULT_SETTINGS.cinemaBannerTitle,
      cinemaBannerText: s(f, 'cinemaBannerText', 140),
      cinemaOn: on(f, 'cinemaOn') ? '1' : '0',
      cinemaMenu: s(f, 'cinemaMenu', 30) || DEFAULT_SETTINGS.cinemaMenu,
      cinemaTitle: s(f, 'cinemaTitle', 80) || DEFAULT_SETTINGS.cinemaTitle,
      cinemaIntro: s(f, 'cinemaIntro', 400),
    });
    await audit(me, 'cinema_textos', 'Textos da aba Cinema');
  });
}

export async function saveMovie(f: FormData) {
  const me = await requireAdmin();
  const id = int(f, 'id');
  await run(id ? `/admin/cinema/${id}` : '/admin/cinema/novo', 'Filme salvo.', async () => {
    const title = s(f, 'title', 120);
    need(title, 'Escreva o nome do filme ou da série.');
    const kind = s(f, 'kind', 10) in KINDS ? s(f, 'kind', 10) : 'filme';
    const cover = await image(f, 'coverFile', 800, 'removeCover');
    const data = {
      title, kind, year: s(f, 'year', 12), synopsis: s(f, 'synopsis', 800), credit: s(f, 'credit', 200),
      position: int(f, 'position'), active: on(f, 'active'), ...(cover !== undefined ? { cover } : {}),
      products: { set: await productIds(f) },
    };
    let movieId = id;
    if (id) await db.movie.update({ where: { id }, data });
    else movieId = (await db.movie.create({ data: { ...data, slug: await uniqueSlug('movie', title), products: { connect: data.products.set } } })).id;
    await audit(me, 'cinema_filme', title);
    return `/admin/cinema/${movieId}`;
  });
}

export async function deleteMovie(f: FormData) {
  const me = await requireAdmin();
  await run('/admin/cinema', 'Filme excluído (as cenas também).', async () => {
    const m = await db.movie.delete({ where: { id: int(f, 'id') } });
    await audit(me, 'cinema_excluido', m.title);
  });
}

export async function saveScene(f: FormData) {
  await requireAdmin();
  const movieId = int(f, 'movieId'), id = int(f, 'id');
  await run(`/admin/cinema/${movieId}#cenas`, 'Cena salva.', async () => {
    const title = s(f, 'title', 120);
    need(title, 'Dê um título para a cena (ex.: "Jantar com bolinhos").');
    const videoUrl = s(f, 'videoUrl', 300);
    need(!videoUrl || videoEmbed(videoUrl), 'Link de vídeo inválido. Use o endereço de um vídeo do YouTube ou do Vimeo.');
    const img = await image(f, 'imageFile', 1200, 'removeImage');
    const pid = int(f, 'productId');
    const productId = pid && (await db.product.findUnique({ where: { id: pid }, select: { id: true } })) ? pid : null;
    const data = { title, character: s(f, 'character', 80), note: s(f, 'note', 400), videoUrl, productId, position: int(f, 'position'), ...(img !== undefined ? { image: img } : {}) };
    await db.movie.findUniqueOrThrow({ where: { id: movieId }, select: { id: true } });
    if (id) await db.movieScene.update({ where: { id }, data });
    else await db.movieScene.create({ data: { ...data, movieId, position: data.position || (await db.movieScene.count({ where: { movieId } })) + 1 } });
  });
}

export async function deleteScene(f: FormData) {
  await requireAdmin();
  const movieId = int(f, 'movieId');
  await run(`/admin/cinema/${movieId}#cenas`, 'Cena excluída.', () => db.movieScene.delete({ where: { id: int(f, 'id') } }));
}

// ================= Quiz =================
export async function saveQuizTexts(f: FormData) {
  const me = await requireAdmin();
  await run('/admin/quiz', 'Textos do quiz salvos.', async () => {
    const banner = await image(f, 'bannerFile', 1600, 'removeBanner');
    await putSettings({
      ...(banner !== undefined ? { quizBanner: banner } : {}),
      quizBannerOverlay: on(f, 'bannerOverlay') ? '1' : '0',
      quizBannerTitle: s(f, 'quizBannerTitle', 60) || DEFAULT_SETTINGS.quizBannerTitle,
      quizBannerText: s(f, 'quizBannerText', 140),
      quizOn: on(f, 'quizOn') ? '1' : '0',
      quizMenu: s(f, 'quizMenu', 30) || DEFAULT_SETTINGS.quizMenu,
      quizTitle: s(f, 'quizTitle', 80) || DEFAULT_SETTINGS.quizTitle,
      quizKicker: s(f, 'quizKicker', 60),
      quizIntro: s(f, 'quizIntro', 400),
      quizButton: s(f, 'quizButton', 40) || DEFAULT_SETTINGS.quizButton,
    });
    await audit(me, 'quiz_textos', 'Textos do quiz');
  });
}

export async function saveQuizProfile(f: FormData) {
  const me = await requireAdmin();
  const id = int(f, 'id');
  await run('/admin/quiz#casas', 'Casa salva.', async () => {
    const name = s(f, 'name', 50);
    need(name, 'Dê um nome para a casa (ex.: Casa Cacau).');
    const img = await image(f, 'imageFile', 900, 'removeImage');
    const color = (QUIZ_COLORS as readonly string[]).includes(s(f, 'color', 12)) ? s(f, 'color', 12) : 'sun';
    const data = {
      name, emoji: s(f, 'emoji', 8), tagline: s(f, 'tagline', 100), description: s(f, 'description', 900), color,
      position: int(f, 'position'), active: on(f, 'active'), ...(img !== undefined ? { image: img } : {}),
    };
    const products = await productIds(f);
    if (id) await db.quizProfile.update({ where: { id }, data: { ...data, products: { set: products } } });
    else await db.quizProfile.create({ data: { ...data, slug: await uniqueSlug('quizProfile', name), position: data.position || (await db.quizProfile.count()) + 1, products: { connect: products } } });
    await audit(me, 'quiz_casa', name);
  });
}

export async function deleteQuizProfile(f: FormData) {
  await requireAdmin();
  await run('/admin/quiz#casas', 'Casa excluída. As respostas que apontavam para ela ficaram sem casa: ligue-as a outra.', () => db.quizProfile.delete({ where: { id: int(f, 'id') } }));
}

/**
 * Pergunta + até 8 respostas num formulário só. Cada resposta tem uma caixinha de pontos (0 a 9) para CADA casa.
 * Resposta com texto vazio é removida. Os pontos ficam na configuração `quizWeights` (ver lib/quiz.ts);
 * `profileId` guarda a casa que mais pontua (serve de reserva e para a lista do painel).
 */
export async function saveQuizQuestion(f: FormData) {
  await requireAdmin();
  const id = int(f, 'id');
  await run('/admin/quiz#perguntas', 'Pergunta salva.', async () => {
    const title = s(f, 'title', 200);
    need(title, 'Escreva a pergunta.');
    const kind = s(f, 'kind', 10) === 'text' ? 'text' : 'choice';
    const houseIds = (await db.quizProfile.findMany({ select: { id: true }, orderBy: [{ position: 'asc' }, { id: 'asc' }] })).map((p) => p.id);
    const rows: { id: number; text: string; emoji: string; points: Record<string, number>; main: number; position: number }[] = [];
    for (let i = 0; i < 8; i++) {
      const points: Record<string, number> = {};
      for (const h of houseIds) { const n = Math.min(int(f, `a${i}_p${h}`), MAX_POINTS); if (n > 0) points[h] = n; }
      const main = houseIds.filter((h) => points[h]).sort((x, y) => points[y] - points[x])[0] ?? 0;
      rows.push({ id: int(f, `a${i}_id`), text: s(f, `a${i}_text`, 120), emoji: s(f, `a${i}_emoji`, 8), points, main, position: i + 1 });
    }
    // Pergunta digitada não tem respostas prontas nem pontos: as linhas de resposta são ignoradas (e apagadas, se existirem).
    if (kind === 'text') for (const r of rows) r.text = '';
    const filled = rows.filter((r) => r.text);
    if (kind === 'choice') {
      need(filled.length >= 2, 'Escreva pelo menos 2 respostas.');
      need(filled.every((r) => r.main), 'Toda resposta precisa dar pontos para pelo menos uma casa (digite um número nas caixinhas ao lado do texto).');
    }
    const active = on(f, 'active');
    await db.$transaction(async (tx) => {
      const q = id
        ? await tx.quizQuestion.update({ where: { id }, data: { title, kind, active, position: int(f, 'position') || undefined } })
        : await tx.quizQuestion.create({ data: { title, kind, active, position: int(f, 'position') || (await tx.quizQuestion.count()) + 1 } });
      const existing = new Set((await tx.quizAnswer.findMany({ where: { questionId: q.id }, select: { id: true } })).map((a) => a.id));
      const row = await tx.setting.findUnique({ where: { key: 'quizWeights' } });
      const weights: QuizWeights = parseWeights(row?.value);
      for (const r of rows) {
        const mine = r.id && existing.has(r.id);
        if (!r.text) { if (mine) { await tx.quizAnswer.delete({ where: { id: r.id } }); delete weights[String(r.id)]; } continue; }
        const data = { text: r.text, emoji: r.emoji, profileId: r.main, position: r.position };
        const saved = mine ? await tx.quizAnswer.update({ where: { id: r.id }, data }) : await tx.quizAnswer.create({ data: { ...data, questionId: q.id } });
        weights[String(saved.id)] = r.points;
      }
      const value = JSON.stringify(weights);
      await tx.setting.upsert({ where: { key: 'quizWeights' }, create: { key: 'quizWeights', value }, update: { value } });
    });
  });
}

export async function deleteQuizQuestion(f: FormData) {
  await requireAdmin();
  await run('/admin/quiz#perguntas', 'Pergunta excluída. Os resultados antigos continuam salvos como estavam.', () => db.quizQuestion.delete({ where: { id: int(f, 'id') } }));
}

export async function deleteQuizResult(f: FormData) {
  await requireAdmin();
  await run('/admin/quiz#respostas', 'Resposta apagada.', () => db.quizResult.delete({ where: { id: int(f, 'id') } }));
}

/** Cria as 4 casas e as 6 perguntas de exemplo, só onde ainda não há nada. */
export async function seedQuizDefaults() {
  await requireAdmin();
  await run('/admin/quiz', 'Modelo pronto criado. Edite os textos, coloque os produtos de cada casa e ative o quiz.', async () => {
    await db.$transaction(async (tx) => {
      if (!(await tx.quizProfile.count())) await tx.quizProfile.createMany({ data: DEFAULT_PROFILES.map((p, i) => ({ ...p, position: i + 1 })) });
      if (!(await tx.quizQuestion.count())) {
        const ps = await tx.quizProfile.findMany({ orderBy: [{ position: 'asc' }, { id: 'asc' }], select: { id: true } });
        for (const [qi, q] of DEFAULT_QUESTIONS.entries()) {
          await tx.quizQuestion.create({
            data: { title: q.title, position: qi + 1, answers: { create: q.answers.map(([text, emoji, pi], ai) => ({ text, emoji, position: ai + 1, profileId: ps[pi]?.id ?? null })) } },
          });
        }
      }
    });
  });
}
