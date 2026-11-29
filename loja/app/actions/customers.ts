'use server';
// Cadastro de cliente feito pela equipe no painel (cliente sem senha, como um "visitante": pode comprar e consultar pedido).
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { audit } from '@/lib/audit';
import { db } from '@/lib/db';
import { onlyDigits, validCpf } from '@/lib/format';
import { ufFromCep } from '@/lib/shipping';

export type CustomerFormState = { error?: string; existingId?: number };

const t = (f: FormData, k: string, max: number) => String(f.get(k) ?? '').trim().slice(0, max);

export async function createCustomerAdmin(_: CustomerFormState, f: FormData): Promise<CustomerFormState> {
  const me = await requireAdmin();
  const name = t(f, 'name', 100);
  const email = t(f, 'email', 120).toLowerCase() || null;
  const phone = onlyDigits(f.get('phone')).slice(0, 13);
  const cpf = onlyDigits(f.get('cpf')).slice(0, 11);
  if (name.length < 2) return { error: 'Informe o nome do cliente.' };
  if (!email && !phone && !cpf) return { error: 'Informe pelo menos um contato: telefone, e-mail ou CPF.' };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { error: 'E-mail inválido (ou deixe em branco).' };
  if (phone && phone.length < 10) return { error: 'Telefone incompleto: informe com DDD.' };
  if (cpf && !validCpf(cpf)) return { error: 'CPF inválido (ou deixe em branco).' };

  const addr = { cep: onlyDigits(f.get('cep')).slice(0, 8), street: t(f, 'street', 150), number: t(f, 'number', 20), complement: t(f, 'complement', 80), district: t(f, 'district', 80), city: t(f, 'city', 80), state: t(f, 'state', 2).toUpperCase() };
  const hasAddress = [addr.cep, addr.street, addr.number, addr.district, addr.city, addr.state].some(Boolean);
  if (hasAddress) {
    if (addr.cep.length !== 8 || !addr.street || !addr.number || !addr.district || !addr.city || addr.state.length !== 2) return { error: 'Endereço incompleto: preencha CEP, rua, número, bairro, cidade e UF (ou deixe tudo em branco).' };
    if (ufFromCep(addr.cep) !== addr.state) return { error: 'O estado não confere com o CEP.' };
  }

  const keys = [...(email ? [{ email }] : []), ...(cpf ? [{ cpf }] : []), ...(phone ? [{ phone }] : [])];
  const dup = await db.customer.findFirst({ where: { OR: keys } });
  if (dup) return { error: `Já existe um cliente com esse contato: "${dup.name}".`, existingId: dup.id };

  let id = 0;
  try {
    // Não marca "aceita novidades": o consentimento é do cliente, não da equipe.
    const c = await db.customer.create({
      data: { name, email, phone, cpf, ...(hasAddress ? { addresses: { create: { label: 'Casa', ...addr } } } : {}) },
    });
    id = c.id;
  } catch (e) {
    if ((e as { code?: string }).code === 'P2002') return { error: 'Já existe um cliente com esse e-mail.' };
    console.error('[clientes]', e);
    return { error: 'Não foi possível salvar. Tente de novo.' };
  }
  await audit(me, 'cliente_criado', `cliente #${id}`);
  revalidatePath('/admin/clientes');
  redirect(`/admin/clientes/${id}?ok=${encodeURIComponent('Cliente cadastrado.')}`);
}
