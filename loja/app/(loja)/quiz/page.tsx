import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getSettings } from '@/lib/settings';
import { getQuiz } from '@/lib/quiz';
import { Quiz } from '@/components/quiz';
import { AccountGate } from '@/components/account-gate';
import { getCustomer } from '@/lib/auth';
import { profileGaps } from '@/lib/cadastro';
import './quiz.css';

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings();
  return { title: s.quizTitle, description: s.quizIntro.slice(0, 160), alternates: { canonical: '/quiz' } };
}

export default async function Page() {
  const s = await getSettings();
  const [{ profiles, questions }, customer] = await Promise.all([getQuiz(), getCustomer()]);
  const gaps = customer ? profileGaps(customer) : [];
  if (s.quizOn !== '1' || profiles.length < 2 || !questions.length) notFound();
  return (
    <>
      <div className="page-hero band band-caramel sunrays"><div className="wrap"><span className="kicker">{s.quizKicker}</span><h1 className="title">{s.quizTitle}</h1></div></div>
      <div className="checker" />
      <div className="wrap section quiz-wrap">
        <div className="quiz-intro">
          {s.quizIntro && <p>{s.quizIntro}</p>}
          {!customer || gaps.length ? <AccountGate voltar="/quiz" logged={!!customer} gaps={gaps} what="descobrir o seu HYPE ID" /> : <Quiz button={s.quizButton} questions={questions.map((q) => ({ id: q.id, title: q.title, kind: q.kind, answers: q.answers.map((a) => ({ id: a.id, text: a.text, emoji: a.emoji })) }))} />}
        </div>
      </div>
    </>
  );
}
