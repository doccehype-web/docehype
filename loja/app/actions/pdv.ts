'use server';
// Ações do PDV. Todas exigem login no painel.
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { CheckoutError } from '@/lib/orders';
import { createPdvOrder, pdvShippingOptions, type PdvInput, type PdvItem } from '@/lib/pdv';
import { onlyDigits } from '@/lib/format';

export async function searchCustomers(query: string) {
  await requireAdmin();
  const q = String(query ?? '').trim().slice(0, 80);
  if (q.length < 2) return [];
  const digits = onlyDigits(q);
  const rows = await db.customer.findMany({
    where: { OR: [{ name: { contains: q, mode: 'insensitive' } }, { email: { contains: q, mode: 'insensitive' } }, ...(digits.length >= 4 ? [{ phone: { contains: digits } }, { cpf: { contains: digits } }] : [])] },
    include: { addresses: { orderBy: { id: 'desc' }, take: 1 }, orders: { where: { cep: { not: '' } }, orderBy: { createdAt: 'desc' }, take: 1 } },
    take: 6, orderBy: { name: 'asc' },
  });
  return rows.map((c) => {
    const a = c.addresses[0] ?? c.orders[0];
    return {
      id: c.id, name: c.name, phone: c.phone, email: c.email ?? '', cpf: c.cpf,
      address: a ? { cep: a.cep, street: a.street, number: a.number, complement: a.complement, district: a.district, city: a.city, state: a.state } : null,
    };
  });
}

export async function quotePdv(cep: string, items: PdvItem[]) {
  await requireAdmin();
  try { return { options: await pdvShippingOptions(String(cep), items), error: '' }; }
  catch (e) { return { options: [], error: e instanceof CheckoutError ? e.message : 'Não foi possível calcular o frete.' }; }
}

export async function submitPdv(input: PdvInput): Promise<{ id?: number; error?: string }> {
  const me = await requireAdmin();
  try {
    const { id } = await createPdvOrder(input, me.name);
    revalidatePath('/', 'layout');
    return { id };
  } catch (e) {
    if (e instanceof CheckoutError) return { error: e.message };
    console.error('[pdv]', e);
    return { error: 'Não foi possível registrar a venda. Confira os dados e tente novamente.' };
  }
}
