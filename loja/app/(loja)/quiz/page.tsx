import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getSettings } from '@/lib/settings';
import { getQuiz } from '@/lib/quiz';
import { Quiz } from '@/components/quiz';
import './quiz.css';

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings();
  return { title: s.quizTitle, description: s.quizIntro.slice(0, 160), alternates: { canonical: '/quiz' } };
}

export default async function Page() {
  const s = await getSettings();
  const { profiles, questions } = await getQuiz();
  if (s.quizOn !== '1' || profiles.length < 2 || !questions.length) notFound();
  return (
    <>
      <div className="page-hero band band-caramel sunrays"><div className="wrap"><span className="kicker">{s.quizKicker}</span><h1 className="title">{s.quizTitle}</h1></div></div>
      <div className="checker" />
      <div className="wrap section quiz-wrap">
        <div className="quiz-intro">
          {s.quizIntro && <p>{s.quizIntro}</p>}
          <Quiz button={s.quizButton} questions={questions.map((q) => ({ id: q.id, title: q.title, kind: q.kind, answers: q.answers.map((a) => ({ id: a.id, text: a.text, emoji: a.emoji })) }))} />
        </div>
      </div>
    </>
  );
}
