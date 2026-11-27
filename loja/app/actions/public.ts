'use server';
// Ações públicas (visitante). Tudo é validado e tem limite de tentativas.
import { db } from '@/lib/db';
import { clientIp, rateLimit } from '@/lib/auth';

export type FormState = { ok?: string; error?: string };
const text = (f: FormData, k: string, max: number) => String(f.get(k) ?? '').trim().slice(0, max);
const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
const limited = async (kind: string) => !(await rateLimit(`${kind}:${await clientIp()}`, 5, 600));
const TOO_MANY = { error: 'Muitas tentativas. Aguarde alguns minutos.' };

export async function subscribe(_: FormState, f: FormData): Promise<FormState> {
  const email = text(f, 'email', 120).toLowerCase();
  if (!isEmail(email)) return { error: 'Digite um e-mail válido.' };
  if (!f.get('consent')) return { error: 'Marque o consentimento para se cadastrar.' };
  if (await limited('lead')) return TOO_MANY;
  await db.lead.upsert({ where: { email }, create: { email, name: text(f, 'name', 80), source: text(f, 'source', 80) || 'newsletter' }, update: {} });
  return { ok: 'Prontinho! Você está na lista da Hype. 🍬' };
}

export async function sendContact(_: FormState, f: FormData): Promise<FormState> {
  const data = { name: text(f, 'name', 80), email: text(f, 'email', 120).toLowerCase(), phone: text(f, 'phone', 30), subject: text(f, 'subject', 120), message: text(f, 'message', 3000) };
  if (!data.name || !isEmail(data.email) || data.message.length < 5) return { error: 'Preencha nome, e-mail válido e mensagem.' };
  if (text(f, 'website', 50)) return { ok: 'Mensagem enviada!' }; // campo-armadilha para robôs
  if (await limited('contact')) return TOO_MANY;
  await db.contactMessage.create({ data });
  return { ok: 'Mensagem recebida! Vamos responder o quanto antes.' };
}

export async function sendReview(_: FormState, f: FormData): Promise<FormState> {
  const productId = Number(f.get('productId')), rating = Number(f.get('rating'));
  const name = text(f, 'name', 60), body = text(f, 'text', 800);
  if (!name || body.length < 5 || !(rating >= 1 && rating <= 5)) return { error: 'Preencha nome, nota e comentário.' };
  if (!(await db.product.findUnique({ where: { id: productId || 0 } }))) return { error: 'Produto não encontrado.' };
  if (await limited('review')) return TOO_MANY;
  await db.review.create({ data: { productId, name, rating: Math.round(rating), text: body } });
  return { ok: 'Obrigado! Sua avaliação aparece depois da moderação.' };
}
