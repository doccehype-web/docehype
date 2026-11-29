'use server';
// Categorias da loja (nome, emoji, ordem, menu, categoria-mãe). Qualquer pessoa da equipe edita,
// como os produtos. O que fica no menu e na home depende só destes dados.
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { audit } from '@/lib/audit';
import { slugify } from '@/lib/format';

const RESERVED = new Set(['hype-box']); // /categoria/hype-box redireciona para a página da Hype Box
const s = (f: FormData, k: string, max = 200) => String(f.get(k) ?? '').trim().slice(0, max);
const int = (f: FormData, k: string) => Math.max(0, Math.floor(Number(s(f, k)) || 0));
const need = (c: unknown, m: string) => { if (!c) throw new Error(m); };

function back(msg: string, type: 'ok' | 'erro' = 'ok'): never {
  revalidatePath('/', 'layout');
  redirect(`/admin/categorias?${type}=${encodeURIComponent(msg)}`);
}

/** Até 2 "letras" visuais (um emoji, ou uma bandeira, conta como 1). */
function cleanEmoji(raw: string) {
  const text = raw.replace(/\s+/g, '');
  const seg = [...new Intl.Segmenter('pt-BR', { granularity: 'grapheme' }).segment(text)].map((x) => x.segment);
  return seg.slice(0, 2).join('') || '🍬';
}

export async function saveCategory(f: FormData) {
  const me = await requireAdmin();
  const id = int(f, 'id');
  let error = '', name = '';
  try {
    name = s(f, 'name', 40);
    need(name, 'Informe o nome da categoria.');
    const slug = slugify(s(f, 'slug', 60) || name);
    need(slug, 'Endereço inválido.');
    need(!RESERVED.has(slug), 'Este endereço é reservado para a Hype Box. Escolha outro.');
    const parentId = int(f, 'parentId') || null;
    if (parentId) {
      need(parentId !== id, 'Uma categoria não pode ser mãe dela mesma.');
      const parent = await db.category.findUnique({ where: { id: parentId } });
      need(parent, 'Categoria-mãe não encontrada.');
      need(!parent!.parentId, 'A categoria-mãe escolhida já é subcategoria de outra. Use só um nível.');
      if (id) need(!(await db.category.count({ where: { parentId: id } })), 'Esta categoria já tem subcategorias, então não pode virar subcategoria.');
    }
    const data = { name, slug, emoji: cleanEmoji(s(f, 'emoji', 40)), description: s(f, 'description', 200), position: int(f, 'position'), inMenu: !!f.get('inMenu'), parentId };
    if (id) await db.category.update({ where: { id }, data });
    else await db.category.create({ data });
    await audit(me, 'categoria_salva', `${data.emoji} ${name} (/${slug})`);
  } catch (e) {
    const err = e as { code?: string; message?: string };
    console.error('[categorias]', e);
    error = err.code === 'P2002' ? 'Já existe uma categoria com esse endereço (slug). Mude o endereço.' : err.code ? 'Não foi possível salvar.' : err.message || 'Erro inesperado.';
  }
  back(error || `Categoria “${name}” salva.`, error ? 'erro' : 'ok');
}

/** Excluir não apaga produtos: eles só perdem esta categoria. Subcategorias viram categorias principais. */
export async function deleteCategory(f: FormData) {
  const me = await requireAdmin();
  const id = int(f, 'id');
  let error = '', label = '';
  try {
    const c = await db.category.findUnique({ where: { id }, include: { _count: { select: { products: true } } } });
    need(c, 'Categoria não encontrada.');
    label = `${c!.emoji} ${c!.name}`;
    await db.category.delete({ where: { id } });
    await audit(me, 'categoria_excluida', `${label} (/${c!.slug}, ${c!._count.products} produtos)`);
  } catch (e) {
    console.error('[categorias]', e);
    error = (e as Error).message || 'Não foi possível excluir.';
  }
  back(error || `Categoria ${label} excluída.`, error ? 'erro' : 'ok');
}
