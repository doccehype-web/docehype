'use server';
// Edição rápida na lista de produtos (2 cliques): nome e marca no produto, preço e estoque na variação.
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { toCents } from '@/lib/format';
import { moveStock } from '@/lib/orders';
import { audit } from '@/lib/audit';

export type QuickField = 'name' | 'brand' | 'price' | 'stock';

/** `id` é do produto (nome/marca) ou da variação (preço/estoque). Devolve a mensagem de erro, se houver. */
export async function quickEdit(field: QuickField, id: number, raw: string): Promise<{ error?: string }> {
  const me = await requireAdmin();
  const value = String(raw ?? '').trim();
  const key = Number(id);
  if (!Number.isInteger(key) || key <= 0) return { error: 'Registro inválido.' };
  try {
    if (field === 'name' || field === 'brand') {
      if (field === 'name' && !value) return { error: 'O nome não pode ficar vazio.' };
      // O endereço (slug) não muda: links já divulgados continuam funcionando.
      await db.product.update({ where: { id: key }, data: field === 'name' ? { name: value.slice(0, 150) } : { brand: value.slice(0, 60) } });
    } else if (field === 'price') {
      const price = toCents(value);
      if (!(price > 0)) return { error: 'Informe um preço maior que zero.' };
      const v = await db.variant.update({ where: { id: key }, data: { price }, include: { product: { select: { name: true } } } });
      await audit(me, 'preco_alterado', `${v.product.name}: ${(price / 100).toFixed(2)}`);
    } else if (field === 'stock') {
      if (!/^\d{1,6}$/.test(value)) return { error: 'Estoque é um número inteiro (0 ou mais).' };
      // Ajusta pela diferença, para ficar no histórico do Estoque.
      await db.$transaction(async (tx) => {
        const v = await tx.variant.findUniqueOrThrow({ where: { id: key }, select: { stock: true } });
        const delta = Number(value) - v.stock;
        if (delta) await moveStock(tx, key, delta, 'Edição rápida na lista de produtos', undefined, me.name);
      });
    } else return { error: 'Campo inválido.' };
  } catch (e) {
    console.error('[edição rápida]', e);
    return { error: 'Não foi possível salvar. Atualize a página e tente de novo.' };
  }
  revalidatePath('/', 'layout');
  return {};
}
