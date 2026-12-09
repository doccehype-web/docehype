'use server';
import { createHash, randomBytes } from 'node:crypto';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { clientIp, loginCustomer, logoutCustomer, rateLimit, requireCustomer } from '@/lib/auth';
import { checkPassword, hashPassword } from '@/lib/password.mjs';
import { onlyDigits, validCpf } from '@/lib/format';
import { sendEmail } from '@/lib/email';
import { fullName, safeReturn } from '@/lib/cadastro';
import { getSettings } from '@/lib/settings';
import type { FormState } from './public';

const sha = (t: string) => createHash('sha256').update(t).digest('hex');

const text = (f: FormData, k: string, max = 150) => String(f.get(k) ?? '').trim().slice(0, max);

export async function login(_: FormState, f: FormData): Promise<FormState> {
  const email = text(f, 'email').toLowerCase();
  if (!(await rateLimit(`login:${await clientIp()}`, 10, 900)) || !(await rateLimit(`login:${email}`, 10, 900))) return { error: 'Muitas tentativas. Aguarde 15 minutos.' };
  const c = await db.customer.findUnique({ where: { email } });
  if (!checkPassword(String(f.get('password') ?? ''), c?.passwordHash)) return { error: 'E-mail ou senha incorretos.' };
  await loginCustomer(c!.id);
  redirect(safeReturn(f.get('voltar')));
}

export async function register(_: FormState, f: FormData): Promise<FormState> {
  const name = text(f, 'name', 100), email = text(f, 'email').toLowerCase(), password = String(f.get('password') ?? '');
  const cpf = onlyDigits(f.get('cpf')), phone = onlyDigits(f.get('phone')).slice(0, 11);
  if (!fullName(name)) return { error: 'Informe seu nome completo (nome e sobrenome).' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { error: 'Informe um e-mail válido.' };
  if (!validCpf(cpf)) return { error: 'Informe um CPF válido (usamos na nota fiscal).' };
  if (phone.length < 10) return { error: 'Informe o WhatsApp com DDD.' };
  if (password.length < 8 || password.length > 100) return { error: 'A senha precisa ter pelo menos 8 caracteres.' };
  if (!f.get('consent')) return { error: 'Aceite a política de privacidade para criar a conta.' };
  if (!(await rateLimit(`register:${await clientIp()}`, 6, 3600))) return { error: 'Muitas tentativas. Aguarde um pouco.' };
  const existing = await db.customer.findUnique({ where: { email }, select: { passwordHash: true } });
  if (existing?.passwordHash) return { error: 'Não foi possível criar a conta com este e-mail. Se já é cliente, faça login.' };
  // E-mail que já comprou como visitante: quem cria a senha precisa provar que é o dono do e-mail (e não ver compras de outra pessoa).
  // A prova é o link enviado por e-mail na recuperação de senha, que funciona para esse cadastro.
  if (existing) return { error: 'Este e-mail já fez compras na loja. Para criar sua senha com segurança, use "Esqueci minha senha": enviamos um link para o seu e-mail e o histórico dos seus pedidos já aparece na conta.' };
  const data = { name, cpf, phone, passwordHash: hashPassword(password), consentAt: new Date(), acceptsNews: !!f.get('news') };
  const c = await db.customer.create({ data: { email, ...data } });
  await loginCustomer(c.id);
  redirect(safeReturn(f.get('voltar')));
}

export async function logout() {
  await logoutCustomer();
  redirect('/conta');
}

export async function saveProfile(_: FormState, f: FormData): Promise<FormState> {
  const c = await requireCustomer();
  const name = text(f, 'name', 100), cpf = onlyDigits(f.get('cpf')), phone = onlyDigits(f.get('phone')).slice(0, 11);
  if (!fullName(name)) return { error: 'Informe seu nome completo (nome e sobrenome).' };
  if (!validCpf(cpf)) return { error: 'Informe um CPF válido (usamos na nota fiscal).' };
  if (phone.length < 10) return { error: 'Informe o WhatsApp com DDD.' };
  await db.customer.update({ where: { id: c.id }, data: { name, cpf, phone, acceptsNews: !!f.get('news') } });
  const back = safeReturn(f.get('voltar'), '');
  if (back) redirect(back);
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

// ---------- esqueci minha senha ----------
const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Manda o link por e-mail. A resposta é sempre a mesma, exista o cadastro ou não (não revela quem é cliente). */
export async function requestReset(_: FormState, f: FormData): Promise<FormState> {
  const email = text(f, 'email').toLowerCase();
  if (!MAIL.test(email)) return { error: 'Digite um e-mail válido.' };
  if (!(await rateLimit(`reset:${await clientIp()}`, 5, 3600)) || !(await rateLimit(`reset:${email}`, 3, 3600))) return { error: 'Muitas tentativas. Aguarde um pouco e tente de novo.' };
  const c = await db.customer.findUnique({ where: { email } });
  if (c) {
    const token = randomBytes(32).toString('hex');
    await db.$transaction([
      db.passwordReset.deleteMany({ where: { customerId: c.id, usedAt: null } }),
      db.passwordReset.create({ data: { customerId: c.id, tokenHash: sha(token), expiresAt: new Date(Date.now() + 3600_000) } }),
    ]);
    const site = (process.env.SITE_URL || 'http://localhost:3000').replace(/\/$/, '');
    const link = `${site}/conta/redefinir?token=${token}`;
    const { storeName } = await getSettings();
    void sendEmail({
      to: email, subject: `Crie uma nova senha na ${storeName}`,
      html: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:auto;padding:24px;background:#fff7e6;color:#24130a;border:3px solid #24130a;border-radius:18px"><h1 style="margin:0 0 12px;font-size:22px">Nova senha</h1><p>Recebemos um pedido para criar uma nova senha na ${storeName}. Clique no botão (vale por 1 hora e só funciona uma vez):</p><p style="margin:22px 0"><a href="${link}" style="background:#d4330a;color:#fff;font-weight:800;text-decoration:none;padding:13px 24px;border-radius:99px;border:3px solid #24130a;display:inline-block">Criar nova senha</a></p><p style="font-size:13px;color:#5a3d2b">Não foi você? Pode ignorar este e-mail: nada muda na sua conta.</p></div>`,
    });
  }
  return { ok: 'Se esse e-mail tiver cadastro, enviamos um link para você criar uma nova senha. Confira também a caixa de spam. O link vale por 1 hora.' };
}

export async function resetPassword(_: FormState, f: FormData): Promise<FormState> {
  const token = text(f, 'token', 100), password = String(f.get('password') ?? ''), again = String(f.get('again') ?? '');
  if (password.length < 8 || password.length > 100) return { error: 'A senha precisa ter pelo menos 8 caracteres.' };
  if (password !== again) return { error: 'As senhas não são iguais.' };
  if (!(await rateLimit(`resetuse:${await clientIp()}`, 10, 3600))) return { error: 'Muitas tentativas. Aguarde um pouco.' };
  const r = await db.passwordReset.findUnique({ where: { tokenHash: sha(token) } });
  if (!r || r.usedAt || r.expiresAt < new Date()) return { error: 'Este link venceu ou já foi usado. Peça um novo em "Esqueci minha senha".' };
  await db.$transaction([
    db.customer.update({ where: { id: r.customerId }, data: { passwordHash: hashPassword(password) } }),
    db.passwordReset.deleteMany({ where: { customerId: r.customerId } }),
    // Quem tinha a conta aberta em outro aparelho (ou invadida) é desconectado.
    db.session.deleteMany({ where: { customerId: r.customerId } }),
  ]);
  await loginCustomer(r.customerId);
  redirect('/conta');
}

export async function removeAddress(f: FormData) {
  const c = await requireCustomer();
  await db.address.deleteMany({ where: { id: Number(f.get('id')), customerId: c.id } });
  revalidatePath('/conta/dados');
}
