'use server';
// Ações do PDV. Todas exigem login no painel.
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { CheckoutError } from '@/lib/orders';
import { createPdvOrder, pdvShippingOptions, type PdvInput, type PdvItem } from '@/lib/pdv';
import { onlyDigits } from '@/lib/format';

const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Clientes já cadastrados, para escolher no lançamento do pedido.
 *  - Campo vazio: os mais recentes (quem comprou por último, depois os cadastros novos).
 *  - Com texto: várias palavras valem juntas ("maria silva"), por nome, e-mail, telefone ou CPF, ignorando acento. */
export async function searchCustomers(query: string) {
  await requireAdmin();
  const q = String(query ?? '').trim().slice(0, 80);
  const include = {
    addresses: { orderBy: { id: 'desc' as const }, take: 1 },
    orders: { where: { cep: { not: '' } }, orderBy: { createdAt: 'desc' as const }, take: 1 },
  };
  type Row = Awaited<ReturnType<typeof db.customer.findMany<{ include: typeof include }>>>[number];
  let rows: Row[] = [];

  if (!q) {
    const last = await db.order.findMany({ orderBy: { createdAt: 'desc' }, take: 60, select: { customerId: true } });
    const ids = [...new Set(last.map((o) => o.customerId))].slice(0, 10);
    const got = await db.customer.findMany({ where: { id: { in: ids } }, include });
    rows = ids.map((id) => got.find((c) => c.id === id)).filter((c): c is Row => !!c);
    if (rows.length < 10) rows = [...rows, ...(await db.customer.findMany({ where: { id: { notIn: ids } }, orderBy: { createdAt: 'desc' }, take: 10 - rows.length, include }))];
  } else if (q.length >= 2) {
    const terms = q.split(/\s+/).filter(Boolean).slice(0, 4);
    rows = await db.customer.findMany({
      where: {
        AND: terms.map((t) => {
          const d = onlyDigits(t);
          return { OR: [{ name: { contains: t, mode: 'insensitive' as const } }, { email: { contains: t, mode: 'insensitive' as const } }, ...(d.length >= 3 ? [{ phone: { contains: d } }, { cpf: { contains: d } }] : [])] };
        }),
      },
      include, take: 10, orderBy: { name: 'asc' },
    });
    // O banco não ignora acento ("joao" não acha "João"): se nada veio, procura de novo sem acento aqui.
    if (!rows.length) {
      const all = await db.customer.findMany({ select: { id: true, name: true, email: true, phone: true, cpf: true }, take: 3000 });
      const nt = terms.map(norm);
      const ids = all.filter((c) => nt.every((t) => norm(`${c.name} ${c.email ?? ''}`).includes(t) || (onlyDigits(t).length >= 3 && `${c.phone}${c.cpf}`.includes(onlyDigits(t))))).slice(0, 10).map((c) => c.id);
      if (ids.length) rows = await db.customer.findMany({ where: { id: { in: ids } }, include, orderBy: { name: 'asc' } });
    }
  }

  return rows.map((c) => {
    const a = c.addresses[0] ?? c.orders[0];
    return {
      id: c.id, name: c.name, phone: c.phone, email: c.email ?? '', cpf: c.cpf,
      city: a ? `${a.city}/${a.state}` : '',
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
