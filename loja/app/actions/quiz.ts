'use server';
// Quiz público. O resultado é calculado AQUI, a partir dos ids das respostas: o navegador não decide a casa.
import { randomBytes } from 'node:crypto';
import { db } from '@/lib/db';
import { clientIp, rateLimit } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { getQuiz, parseWeights, pickWinner, pointsOf } from '@/lib/quiz';

export type QuizInput = { answers: number[]; texts?: Record<string, string>; name?: string; email?: string; consent?: boolean; website?: string };
export type QuizOutput = { token?: string; error?: string };

const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

export async function submitQuiz(input: QuizInput): Promise<QuizOutput> {
  const s = await getSettings();
  if (s.quizOn !== '1') return { error: 'O quiz está fora do ar no momento.' };
  if (input.website) return { error: 'Não foi possível concluir.' }; // campo-armadilha para robôs
  if (!(await rateLimit(`quiz:${await clientIp()}`, 12, 600))) return { error: 'Muitas tentativas. Aguarde alguns minutos.' };

  const picked = Array.isArray(input.answers) ? input.answers.map(Number).filter((n) => Number.isInteger(n)) : [];
  const { profiles, questions } = await getQuiz();
  if (profiles.length < 2 || !questions.length) return { error: 'O quiz ainda não está pronto.' };

  // Uma resposta válida para CADA pergunta de escolha. Pergunta digitada é livre, opcional e não vale pontos.
  const chosen = [];
  const typed: { q: string; a: string }[] = [];
  const texts = input.texts && typeof input.texts === 'object' ? input.texts : {};
  for (const q of questions) {
    if (q.kind === 'text') {
      const t = String(texts[String(q.id)] ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
      if (t) typed.push({ q: q.title, a: t });
      continue;
    }
    const a = q.answers.find((x) => picked.includes(x.id));
    if (!a) return { error: 'Responda todas as perguntas para ver o resultado.' };
    chosen.push({ q, a });
  }
  const weights = parseWeights(s.quizWeights);
  const { winner } = pickWinner(chosen.map((c) => pointsOf(c.a, weights)), profiles.map((p) => p.id));
  const profile = profiles.find((p) => p.id === winner) ?? profiles[0];

  const name = String(input.name ?? '').trim().slice(0, 80);
  const email = String(input.email ?? '').trim().toLowerCase().slice(0, 120);
  if (email && !isEmail(email)) return { error: 'Digite um e-mail válido (ou deixe em branco).' };
  if (email && !input.consent) return { error: 'Marque o consentimento para receber novidades por e-mail, ou deixe o e-mail em branco.' };

  const token = randomBytes(12).toString('base64url');
  await db.quizResult.create({
    data: {
      token, profileId: profile.id, profileName: profile.name, name, email, consent: !!(email && input.consent),
      answers: JSON.stringify([
        ...chosen.map((c) => ({ q: c.q.title, a: `${c.a.emoji ? `${c.a.emoji} ` : ''}${c.a.text}` })),
        ...typed.map((t) => ({ ...t, typed: true })),
      ]),
    },
  });
  // Quem deixou o e-mail com consentimento entra na lista do clube (sem e-mail de boas-vindas: já está vendo o resultado).
  if (email && input.consent) await db.lead.upsert({ where: { email }, create: { email, name, source: 'quiz' }, update: {} });
  return { token };
}
