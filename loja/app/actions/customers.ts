'use server';
// Cadastro de cliente feito pela equipe no painel. Cria sem senha (como um "visitante": pode comprar e consultar pedido)
// e edita os dados que a NF-e pede: pessoa física ou jurídica, CPF/CNPJ, inscrição estadual.
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { audit } from '@/lib/audit';
import { db } from '@/lib/db';
import { onlyDigits, validCpf } from '@/lib/format';
import { validCnpj } from '@/lib/cadastro';
import { ufFromCep } from '@/lib/shipping';

export type CustomerFormState = { error?: string; existingId?: number };

const t = (f: FormData, k: string, max: number) => String(f.get(k) ?? '').trim().slice(0, max);

export async function saveCustomerAdmin(_: CustomerFormState, f: FormData): Promise<CustomerFormState> {
  const me = await requireAdmin();
  const id = Math.max(0, Math.floor(Number(f.get('id')) || 0));
  const name = t(f, 'name', 100);
  const personType = t(f, 'personType', 1) === 'J' ? 'J' : 'F';
  const email = t(f, 'email', 120).toLowerCase() || null;
  const phone = onlyDigits(f.get('phone')).slice(0, 13);
  const cpf = onlyDigits(f.get('cpf')).slice(0, 11);
  const cnpj = personType === 'J' ? onlyDigits(f.get('cnpj')).slice(0, 14) : '';
  const companyName = personType === 'J' ? t(f, 'companyName', 120) : '';
  const ieIndicator = personType === 'J' ? (['1', '2', '9'].includes(t(f, 'ieIndicator', 1)) ? t(f, 'ieIndicator', 1) : '9') : '9';
  const stateReg = personType === 'J' && ieIndicator === '1' ? t(f, 'stateReg', 20).replace(/[^0-9A-Za-z.\-/]/g, '') : '';
  const notes = t(f, 'notes', 1000);

  if (name.length < 2) return { error: personType === 'J' ? 'Informe o nome fantasia (ou nome do contato).' : 'Informe o nome do cliente.' };
  if (!email && !phone && !cpf && !cnpj) return { error: 'Informe pelo menos um contato ou documento: telefone, e-mail, CPF ou CNPJ.' };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { error: 'E-mail inválido (ou deixe em branco).' };
  if (phone && phone.length < 10) return { error: 'Telefone incompleto: informe com DDD.' };
  if (cpf && !validCpf(cpf)) return { error: 'CPF inválido (ou deixe em branco).' };
  if (personType === 'J') {
    if (companyName.length < 3) return { error: 'Informe a razão social da empresa.' };
    if (!validCnpj(cnpj)) return { error: 'CNPJ inválido. Confira os 14 números.' };
    if (ieIndicator === '1' && stateReg.length < 5) return { error: 'Informe a inscrição estadual (ou marque "não contribuinte" / "isento").' };
  }

  const addr = { cep: onlyDigits(f.get('cep')).slice(0, 8), street: t(f, 'street', 150), number: t(f, 'number', 20), complement: t(f, 'complement', 80), district: t(f, 'district', 80), city: t(f, 'city', 80), state: t(f, 'state', 2).toUpperCase() };
  const hasAddress = !id && [addr.cep, addr.street, addr.number, addr.district, addr.city, addr.state].some(Boolean);
  if (hasAddress) {
    if (addr.cep.length !== 8 || !addr.street || !addr.number || !addr.district || !addr.city || addr.state.length !== 2) return { error: 'Endereço incompleto: preencha CEP, rua, número, bairro, cidade e UF (ou deixe tudo em branco).' };
    if (ufFromCep(addr.cep) !== addr.state) return { error: 'O estado não confere com o CEP.' };
  }

  const keys = [...(email ? [{ email }] : []), ...(cpf ? [{ cpf }] : []), ...(cnpj ? [{ cnpj }] : []), ...(phone ? [{ phone }] : [])];
  const dup = await db.customer.findFirst({ where: { OR: keys, ...(id ? { id: { not: id } } : {}) } });
  if (dup) return { error: `Já existe um cliente com esse contato ou documento: "${dup.name}".`, existingId: dup.id };

  const fields = { name, email, phone, cpf, personType, companyName, cnpj, stateReg, ieIndicator, notes };
  let savedId = id;
  try {
    if (id) {
      await db.customer.update({ where: { id }, data: fields });
    } else {
      // Não marca "aceita novidades": o consentimento é do cliente, não da equipe.
      savedId = (await db.customer.create({ data: { ...fields, ...(hasAddress ? { addresses: { create: { label: 'Casa', ...addr } } } : {}) } })).id;
    }
  } catch (e) {
    if ((e as { code?: string }).code === 'P2002') return { error: 'Já existe um cliente com esse e-mail.' };
    console.error('[clientes]', e);
    return { error: 'Não foi possível salvar. Tente de novo.' };
  }
  await audit(me, 'cliente_criado', `cliente #${savedId}${id ? ' (editado)' : ''}`);
  revalidatePath('/admin/clientes');
  redirect(`/admin/clientes/${savedId}?ok=${encodeURIComponent(id ? 'Cadastro atualizado.' : 'Cliente cadastrado.')}`);
}
