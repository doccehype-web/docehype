'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { clientIp, loginCustomer, logoutCustomer, rateLimit, requireCustomer } from '@/lib/auth';
import { checkPassword, hashPassword } from '@/lib/password.mjs';
import { onlyDigits, validCpf } from '@/lib/format';
import type { FormState } from './public';

const text = (f: FormData, k: string, max = 150) => String(f.get(k) ?? '').trim().slice(0, max);

export async function login(_: FormState, f: FormData): Promise<FormState> {
  const email = text(f, 'email').toLowerCase();
  if (!(await rateLimit(`login:${await clientIp()}`, 10, 900)) || !(await rateLimit(`login:${email}`, 10, 900))) return { error: 'Muitas tentativas. Aguarde 15 minutos.' };
  const c = await db.customer.findUnique({ where: { email } });
  if (!checkPassword(String(f.get('password') ?? ''), c?.passwordHash)) return { error: 'E-mail ou senha incorretos.' };
  await loginCustomer(c!.id);
  redirect('/conta');
}

export async function register(_: FormState, f: FormData): Promise<FormState> {
  const name = text(f, 'name', 100), email = text(f, 'email').toLowerCase(), password = String(f.get('password') ?? '');
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { error: 'Informe nome e um e-mail válido.' };
  if (password.length < 8 || password.length > 100) return { error: 'A senha precisa ter pelo menos 8 caracteres.' };
  if (!f.get('consent')) return { error: 'Aceite a política de privacidade para criar a conta.' };
  if (!(await rateLimit(`register:${await clientIp()}`, 6, 3600))) return { error: 'Muitas tentativas. Aguarde um pouco.' };
  const existing = await db.customer.findUnique({ where: { email }, include: { orders: { select: { code: true } } } });
  if (existing?.passwordHash) return { error: 'Não foi possível criar a conta com este e-mail. Se já é cliente, faça login.' };
  // Quem comprou como visitante precisa provar que é o dono antes de ver o histórico.
  if (existing?.orders.length) {
    const code = text(f, 'orderCode', 20).toUpperCase();
    if (!existing.orders.some((o) => o.code === code)) return { error: 'Este e-mail já tem compras. Informe o código de um dos pedidos para confirmar que é você.' };
  }
  const data = { name, passwordHash: hashPassword(password), consentAt: new Date(), acceptsNews: !!f.get('news') };
  const c = await db.customer.upsert({ where: { email }, create: { email, ...data }, update: data });
  await loginCustomer(c.id);
  redirect('/conta');
}

export async function logout() {
  await logoutCustomer();
  redirect('/conta');
}

export async function saveProfile(_: FormState, f: FormData): Promise<FormState> {
  const c = await requireCustomer();
  const name = text(f, 'name', 100), cpf = onlyDigits(f.get('cpf'));
  if (!name) return { error: 'Informe seu nome.' };
  if (cpf && !validCpf(cpf)) return { error: 'CPF inválido.' };
  await db.customer.update({ where: { id: c.id }, data: { name, cpf, phone: onlyDigits(f.get('phone')).slice(0, 11), acceptsNews: !!f.get('news') } });
  revalidatePath('/conta/dados');
  return { ok: 'Dados salvos.' };
}

export async function addAddress(_: FormState, f: FormData): Promise<FormState> {
  const c = await requireCustomer();
  const data = { label: text(f, 'label', 30) || 'Casa', cep: onlyDigits(f.get('cep')).slice(0, 8), street: text(f, 'street'), number: text(f, 'number', 20), complement: text(f, 'complement', 80), district: text(f, 'district', 80), city: text(f, 'city', 80), state: text(f, 'state', 2).toUpperCase() };
  if (data.cep.length !== 8 || !data.street || !data.number || !data.city || data.state.length !== 2) return { error: 'Complete o endereço.' };
  if ((await db.address.count({ where: { customerId: c.id } })) >= 10) return { error: 'Limite de 10 endereços.' };
  await db.address.create({ data: { ...data, customerId: c.id } });
  revalidatePath('/conta/dados');
  return { ok: 'Endereço salvo.' };
}

export async function removeAddress(f: FormData) {
  const c = await requireCustomer();
  await db.address.deleteMany({ where: { id: Number(f.get('id')), customerId: c.id } });
  revalidatePath('/conta/dados');
}
