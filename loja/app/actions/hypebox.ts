'use server';
// Hype Box (público): grava as respostas do questionário (e as escolhas de produtos das boxes Plus e Ultra)
// e devolve a "ficha" que acompanha a box no carrinho.
import { db } from '@/lib/db';
import { clientIp, getCustomer, rateLimit } from '@/lib/auth';
import { profileGaps } from '@/lib/cadastro';
import { appliesTo, newToken, validateAnswers, modeOf } from '@/lib/hypebox';
import { listChoices, validatePicks, type Choices } from '@/lib/hypebox-pick';

export type BoxSubmit = { error?: string; token?: string; variantId?: number; name?: string; price?: number };
export type PickInput = { option: string; items: number[]; soda?: number | null };

/** Produtos que o cliente pode escolher nesta box (só o que tem em estoque). Box 100% surpresa não tem lista. */
export async function getBoxChoices(tierId: number): Promise<{ choices?: Choices; error?: string }> {
  if (!(await rateLimit(`boxchoices:${await clientIp()}`, 60, 600))) return { error: 'Muitas tentativas. Aguarde um pouco e tente de novo.' };
  const tier = await db.boxTier.findFirst({ where: { id: Number(tierId) || 0, active: true, variant: { active: true } } });
  if (!tier) return { error: 'Esse tamanho de Hype Box não está disponível.' };
  return { choices: await listChoices(modeOf(tier.mode)) };
}

export async function submitBoxResponse(input: { tierId: number; answers: Record<string, string[] | string>; pick?: PickInput | null }): Promise<BoxSubmit> {
  if (!(await rateLimit(`box:${await clientIp()}`, 20, 3600))) return { error: 'Muitas tentativas. Aguarde um pouco e tente de novo.' };
  // Só cliente cadastrado: a loja precisa do nome e do WhatsApp para saber por que não fechou.
  const customer = await getCustomer();
  if (!customer || profileGaps(customer).length) return { error: 'Entre na sua conta e complete o cadastro para montar a sua box.' };
  const tier = await db.boxTier.findFirst({ where: { id: Number(input?.tierId) || 0, active: true, variant: { active: true } }, include: { variant: true } });
  if (!tier) return { error: 'Esse tamanho de Hype Box não está disponível.' };
  if (tier.variant.stock <= 0) return { error: `A Hype Box ${tier.name} esgotou. Escolha outro tamanho ou volte em breve.` };

  // Questionário: perguntas de todas as boxes + as deste tamanho.
  const questions = (await db.boxQuestion.findMany({ where: { active: true }, orderBy: [{ position: 'asc' }, { id: 'asc' }] })).filter((q) => appliesTo(q, tier.id));
  const { answers, error } = validateAnswers(questions, input?.answers);
  if (error) return { error };

  // Escolha de produtos (Plus/Ultra). O servidor confere estoque, categoria e limite de preço de cada item.
  const { picks, error: pickError } = await validatePicks({ mode: tier.mode, price: tier.variant.price }, input?.pick);
  if (pickError) return { error: pickError };

  const token = newToken();
  await db.boxResponse.create({ data: { token, name: customer.name, phone: customer.phone, variantId: tier.variantId, tierName: tier.name, answers: JSON.stringify(answers), picks: picks ? JSON.stringify(picks) : '' } });
  // Respostas que ninguém levou ao pedido não ficam para sempre.
  await db.boxResponse.deleteMany({ where: { orderId: null, createdAt: { lt: new Date(Date.now() - 14 * 86400_000) } } });
  return { token, variantId: tier.variantId, name: `Hype Box ${tier.name}`, price: tier.variant.price };
}
