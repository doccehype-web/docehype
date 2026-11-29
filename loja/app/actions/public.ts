'use server';
// Ações públicas (visitante). Tudo é validado e tem limite de tentativas.
import { db } from '@/lib/db';
import { clientIp, getCustomer, rateLimit } from '@/lib/auth';
import { isFile, saveImage } from '@/lib/uploads';
import { getSettings } from '@/lib/settings';
import { sendEmail, welcomeEmail } from '@/lib/email';

export type FormState = { ok?: string; error?: string; redirect?: string };
const text = (f: FormData, k: string, max: number) => String(f.get(k) ?? '').trim().slice(0, max);
const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
const limited = async (kind: string) => !(await rateLimit(`${kind}:${await clientIp()}`, 5, 600));
const TOO_MANY = { error: 'Muitas tentativas. Aguarde alguns minutos.' };

export async function subscribe(_: FormState, f: FormData): Promise<FormState> {
  const email = text(f, 'email', 120).toLowerCase();
  if (!isEmail(email)) return { error: 'Digite um e-mail válido.' };
  if (!f.get('consent')) return { error: 'Marque o consentimento para se cadastrar.' };
  if (await limited('lead')) return TOO_MANY;
  const isNew = !(await db.lead.findUnique({ where: { email } }));
  const name = text(f, 'name', 80);
  await db.lead.upsert({ where: { email }, create: { email, name, source: text(f, 'source', 80) || 'newsletter' }, update: {} });
  const s = await getSettings();
  const groupUrl = /^https:\/\/chat\.whatsapp\.com\//.test(s.clubGroupUrl) ? s.clubGroupUrl : '';
  // Boas-vindas só para e-mail novo (evita usar o formulário para encher a caixa de alguém). Sem chave do Resend, só não envia.
  if (isNew) {
    const mail = welcomeEmail({ name, storeName: s.storeName, groupUrl, siteUrl: process.env.SITE_URL?.startsWith('https://') ? process.env.SITE_URL : '' });
    void sendEmail({ to: email, subject: mail.subject, html: mail.html });
  }
  return groupUrl
    ? { ok: 'Prontinho! Você está na lista da Hype. 🍬 Agora vamos te levar para o grupo do clube no WhatsApp.', redirect: groupUrl }
    : { ok: 'Prontinho! Você está na lista da Hype. 🍬' };
}

export async function sendContact(_: FormState, f: FormData): Promise<FormState> {
  const data = { name: text(f, 'name', 80), email: text(f, 'email', 120).toLowerCase(), phone: text(f, 'phone', 30), subject: text(f, 'subject', 120), message: text(f, 'message', 3000) };
  if (!data.name || !isEmail(data.email) || data.message.length < 5) return { error: 'Preencha nome, e-mail válido e mensagem.' };
  if (text(f, 'website', 50)) return { ok: 'Mensagem enviada!' }; // campo-armadilha para robôs
  if (await limited('contact')) return TOO_MANY;
  await db.contactMessage.create({ data });
  return { ok: 'Mensagem recebida! Vamos responder o quanto antes.' };
}

/** Caixinha de sugestão do rodapé: anônima (nome e contato são opcionais). */
export async function sendSuggestion(_: FormState, f: FormData): Promise<FormState> {
  const message = text(f, 'message', 1000);
  if (message.length < 5) return { error: 'Escreva sua sugestão (pelo menos algumas palavras).' };
  if (text(f, 'website', 50)) return { ok: 'Obrigado pela sugestão!' }; // campo-armadilha para robôs
  if (await limited('suggestion')) return TOO_MANY;
  await db.suggestion.create({ data: { message, name: text(f, 'name', 80), contact: text(f, 'contact', 120) } });
  return { ok: 'Obrigado! Sua sugestão chegou para a equipe da Hype. 💛' };
}

export async function sendReview(_: FormState, f: FormData): Promise<FormState> {
  const productId = Number(f.get('productId')), rating = Number(f.get('rating'));
  const name = text(f, 'name', 60), body = text(f, 'text', 800);
  if (!name || body.length < 5 || !(rating >= 1 && rating <= 5)) return { error: 'Preencha nome, nota e comentário.' };
  if (!(await db.product.findUnique({ where: { id: productId || 0 } }))) return { error: 'Produto não encontrado.' };
  const files = f.getAll('photos').filter(isFile);
  if (files.length > 3) return { error: 'Envie no máximo 3 fotos.' };
  if (files.some((x) => !x.type.startsWith('image/') || x.size > 8 * 1024 * 1024)) return { error: 'As fotos precisam ser imagens de até 8 MB cada.' };
  if (await limited('review')) return TOO_MANY;
  // Foto vai por sharp (reprocessa e descarta o que não for imagem de verdade). Só depois de passar nas checagens.
  const saved: string[] = [];
  try {
    for (const file of files) saved.push(await saveImage(file, 'avaliacoes', 1200));
  } catch {
    return { error: 'Não consegui ler uma das fotos. Tente outra imagem (JPG, PNG ou WebP).' };
  }
  // "Compra verificada": cliente logado com pedido pago que contém este produto.
  const me = await getCustomer();
  const verified = !!me && !!(await db.orderItem.findFirst({ where: { productId, order: { customerId: me.id, paymentStatus: 'aprovado' } }, select: { id: true } }));
  await db.review.create({ data: { productId, name, rating: Math.round(rating), text: body, photos: saved.join('\n'), verified } });
  return { ok: 'Obrigado! Sua avaliação aparece depois que a equipe conferir.' };
}
