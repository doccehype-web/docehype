'use server';
// Aba "Hype Box" do painel: tamanhos (preço e estoque), perguntas do questionário e modelo pronto.
// Só administrador mexe; o perfil operacional apenas lê as respostas.
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { audit } from '@/lib/audit';
import { toCents } from '@/lib/format';
import { isFile, saveImage } from '@/lib/uploads';
import { moveStock } from '@/lib/orders';
import { BOX_COLORS, BOX_MODES, DEFAULT_QUESTIONS, DEFAULT_TIERS, ensureContainerProduct, parseOptions } from '@/lib/hypebox';

const s = (f: FormData, k: string, max = 300) => String(f.get(k) ?? '').trim().slice(0, max);
const n = (f: FormData, k: string) => { const v = Number(s(f, k).replace(',', '.')); return Number.isFinite(v) ? v : 0; };
const int = (f: FormData, k: string) => Math.max(0, Math.floor(n(f, k)));
const on = (f: FormData, k: string) => !!f.get(k);
const need = (cond: unknown, msg: string) => { if (!cond) throw new Error(msg); };

function back(anchor: string, msg: string, type: 'ok' | 'erro' = 'ok'): never {
  revalidatePath('/', 'layout');
  redirect(`/admin/hype-box?${type}=${encodeURIComponent(msg)}#${anchor}`);
}
async function run(anchor: string, ok: string, fn: () => Promise<unknown>): Promise<never> {
  let error = '';
  try { await fn(); } catch (e) {
    const err = e as { code?: string; message?: string };
    console.error('[hype-box]', e);
    error = err.code ? 'Não foi possível salvar.' : err.message || 'Erro inesperado.';
  }
  back(anchor, error || ok, error ? 'erro' : 'ok');
}

export async function saveTier(f: FormData) {
  const me = await requireAdmin(true);
  const id = int(f, 'id');
  await run('tamanhos', 'Tamanho salvo.', async () => {
    const name = s(f, 'name', 40), price = toCents(f.get('price')), stock = int(f, 'stock');
    need(name, 'Informe o nome do tamanho (ex.: Classic).');
    need(price > 0, 'Informe o preço da box.');
    const color = s(f, 'color', 20) in BOX_COLORS ? s(f, 'color', 20) : 'sun';
    // Imagem da box: envia um arquivo novo (opção de tirar fundo preto), ou volta ao desenho padrão.
    const file = f.get('image');
    const image = isFile(file) ? await saveImage(file, 'banners', 1200, false, on(f, 'blackBg')) : on(f, 'removeImage') ? '' : undefined;
    const mode = s(f, 'mode', 20) in BOX_MODES ? s(f, 'mode', 20) : 'surprise';
    const data = { ...(image !== undefined ? { image } : {}), name, mode, tagline: s(f, 'tagline', 80), description: s(f, 'description', 400), includes: s(f, 'includes', 60), color, weightGrams: Math.max(100, int(f, 'weightGrams') || 1500), position: int(f, 'position'), active: on(f, 'active') };
    await db.$transaction(async (tx) => {
      const productId = await ensureContainerProduct(tx);
      if (id) {
        const t = await tx.boxTier.findUniqueOrThrow({ where: { id }, include: { variant: true } });
        await tx.variant.update({ where: { id: t.variantId }, data: { name, price, active: data.active } });
        await tx.boxTier.update({ where: { id }, data });
        // Estoque = quantas boxes dá para montar. Ajusta pela diferença e deixa o histórico no Estoque.
        if (stock !== t.variant.stock) await moveStock(tx, t.variantId, stock - t.variant.stock, 'Ajuste na aba Hype Box', undefined, me.name);
      } else {
        const v = await tx.variant.create({ data: { productId, name, price, stock: 0, minStock: 0, active: data.active, position: await tx.variant.count({ where: { productId } }) } });
        await tx.boxTier.create({ data: { ...data, variantId: v.id } });
        if (stock > 0) await moveStock(tx, v.id, stock, 'Cadastro da Hype Box', undefined, me.name);
      }
    });
    await audit(me, 'hypebox_tamanho', `${name} · ${(price / 100).toFixed(2)} · estoque ${stock}`);
  });
}

export async function saveQuestion(f: FormData) {
  await requireAdmin(true);
  const id = int(f, 'id');
  await run('perguntas', 'Pergunta salva.', async () => {
    const title = s(f, 'title', 160);
    const type = ['single', 'multi', 'text'].includes(s(f, 'type')) ? s(f, 'type') : 'single';
    const options = parseOptions(String(f.get('options') ?? ''));
    need(title, 'Escreva a pergunta.');
    need(type === 'text' || options.length >= 2, 'Escreva pelo menos 2 opções (uma por linha).');
    // Em quais boxes a pergunta aparece. Nenhuma marcada (ou todas) = todas as boxes.
    const all = (await db.boxTier.findMany({ select: { id: true } })).map((t) => t.id);
    const marked = f.getAll('tierIds').map(Number).filter((tid) => all.includes(tid));
    const tierIds = marked.length === all.length ? '' : marked.join(',');
    const data = { title, hint: s(f, 'hint', 200), type, options: type === 'text' ? '' : options.join('\n'), required: on(f, 'required'), active: on(f, 'active'), position: int(f, 'position'), tierId: null, tierIds };
    if (id) await db.boxQuestion.update({ where: { id }, data });
    else await db.boxQuestion.create({ data: { ...data, position: data.position || (await db.boxQuestion.count()) + 1 } });
  });
}

export async function deleteQuestion(f: FormData) {
  await requireAdmin(true);
  await run('perguntas', 'Pergunta excluída. As respostas antigas continuam salvas como estavam.', () => db.boxQuestion.delete({ where: { id: int(f, 'id') } }));
}

/** Cria os 3 tamanhos (R$150, R$250, R$400) e as perguntas sugeridas, só onde ainda não há nada. */
export async function seedBoxDefaults() {
  await requireAdmin(true);
  await run('tamanhos', 'Modelo pronto criado. Os tamanhos começam com estoque 0 (esgotados): confira os dados e informe quantas boxes dá para montar para liberar a venda.', async () => {
    await db.$transaction(async (tx) => {
      if (!(await tx.boxTier.count())) {
        const productId = await ensureContainerProduct(tx);
        for (const [i, t] of DEFAULT_TIERS.entries()) {
          const v = await tx.variant.create({ data: { productId, name: t.name, price: t.price, stock: 0, minStock: 0, active: true, position: i } });
          await tx.boxTier.create({ data: { variantId: v.id, name: t.name, mode: t.mode, tagline: t.tagline, description: t.description, includes: t.includes, color: t.color, image: t.image, weightGrams: t.weightGrams, position: i } });
        }
      }
      if (!(await tx.boxQuestion.count())) {
        await tx.boxQuestion.createMany({ data: DEFAULT_QUESTIONS.map((q, i) => ({ ...q, position: i + 1 })) });
      }
    });
  });
}
