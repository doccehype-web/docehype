'use server';
// Hype Box (público): grava as respostas do questionário e devolve a "ficha" que acompanha a box no carrinho.
import { db } from '@/lib/db';
import { clientIp, rateLimit } from '@/lib/auth';
import { newToken, validateAnswers } from '@/lib/hypebox';

export type BoxSubmit = { error?: string; token?: string; variantId?: number; name?: string; price?: number };

export async function submitBoxResponse(input: { tierId: number; answers: Record<string, string[] | string> }): Promise<BoxSubmit> {
  if (!(await rateLimit(`box:${await clientIp()}`, 20, 3600))) return { error: 'Muitas tentativas. Aguarde um pouco e tente de novo.' };
  const tier = await db.boxTier.findFirst({ where: { id: Number(input?.tierId) || 0, active: true, variant: { active: true } }, include: { variant: true } });
  if (!tier) return { error: 'Esse tamanho de Hype Box não está disponível.' };
  if (tier.variant.stock <= 0) return { error: `A Hype Box ${tier.name} esgotou. Escolha outro tamanho ou volte em breve.` };

  const questions = await db.boxQuestion.findMany({ where: { active: true }, orderBy: [{ position: 'asc' }, { id: 'asc' }] });
  const { answers, error } = validateAnswers(questions, input?.answers);
  if (error) return { error };

  const token = newToken();
  await db.boxResponse.create({ data: { token, variantId: tier.variantId, tierName: tier.name, answers: JSON.stringify(answers) } });
  // Respostas que ninguém levou ao pedido não ficam para sempre.
  await db.boxResponse.deleteMany({ where: { orderId: null, createdAt: { lt: new Date(Date.now() - 14 * 86400_000) } } });
  return { token, variantId: tier.variantId, name: `Hype Box ${tier.name}`, price: tier.variant.price };
}
