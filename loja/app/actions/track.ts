'use server';
// Consulta pública de pedido: número do pedido + e-mail (ou CPF) de quem comprou.
// A resposta de erro é sempre a mesma, para ninguém descobrir quais pedidos existem.
import { redirect } from 'next/navigation';
import { clientIp, rateLimit } from '@/lib/auth';
import { db } from '@/lib/db';
import { onlyDigits } from '@/lib/format';
import type { FormState } from './public';

export async function trackOrder(_: FormState, f: FormData): Promise<FormState> {
  if (!(await rateLimit(`track:${await clientIp()}`, 12, 900))) return { error: 'Muitas tentativas. Aguarde alguns minutos.' };
  const code = String(f.get('code') ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
  const who = String(f.get('who') ?? '').trim().toLowerCase().slice(0, 120);
  const notFound = { error: 'Não encontramos esse pedido. Confira o número e o e-mail (ou CPF) usados na compra.' };
  if (!code || !who) return notFound;
  const o = await db.order.findUnique({ where: { code }, include: { customer: true } });
  const cpf = onlyDigits(who);
  const emailOk = !!o?.customer.email && o.customer.email.toLowerCase() === who;
  const cpfOk = cpf.length === 11 && !!o && onlyDigits(o.customer.cpf) === cpf;
  if (!o || !(emailOk || cpfOk)) return notFound;
  redirect(`/pedido/${o.code}?t=${o.accessToken}`);
}
