'use client';
// Quiz passo a passo: uma pergunta por tela, barra de progresso, voltar, e um passo final para ver o resultado.
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { submitQuiz } from '@/app/actions/quiz';

type Q = { id: number; title: string; kind: string; answers: { id: number; text: string; emoji: string }[] };

export function Quiz({ questions, button }: { questions: Q[]; button: string }) {
  const router = useRouter();
  const [step, setStep] = useState(-1); // -1 = início, 0..n-1 = perguntas, n = ver resultado
  const [picked, setPicked] = useState<Record<number, number>>({});
  const [texts, setTexts] = useState<Record<number, string>>({}); // perguntas digitadas (não valem pontos)
  const [website, setWebsite] = useState(''); // campo-armadilha para robôs
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const n = questions.length;

  async function finish() {
    setError(''); setSending(true);
    try {
      const r = await submitQuiz({ answers: Object.values(picked), texts: Object.fromEntries(Object.entries(texts).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v)), website });
      if (r.token) { router.push(`/quiz/resultado/${r.token}`); return; }
      setError(r.error || 'Não foi possível concluir. Tente de novo.');
    } catch { setError('Falha de conexão. Tente de novo.'); }
    setSending(false);
  }

  if (step < 0) return <button className="btn btn-red btn-lg" onClick={() => setStep(0)}>{button}</button>;

  if (step >= n) {
    return (
      <div className="quiz-box card pad">
        <h2>Quase lá! 🎉</h2>
        <p style={{ margin: '8px 0 16px' }}>Todas as perguntas respondidas. Bora descobrir a sua casa?</p>
        <input name="website" tabIndex={-1} autoComplete="off" className="sr-only" aria-hidden value={website} onChange={(e) => setWebsite(e.target.value)} />
        {error && <p className="alert alert-err" role="alert">{error}</p>}
        <div className="quiz-actions">
          <button className="btn btn-red" disabled={sending} onClick={finish}>{sending ? 'Calculando…' : 'Ver minha casa'}</button>
          <button className="linkbtn" disabled={sending} onClick={() => setStep(n - 1)}>← Voltar</button>
        </div>
      </div>
    );
  }

  const q = questions[step];
  return (
    <div className="quiz-box card pad">
      <div className="quiz-progress" role="progressbar" aria-valuemin={1} aria-valuemax={n} aria-valuenow={step + 1} aria-label={`Pergunta ${step + 1} de ${n}`}>
        <div style={{ width: `${((step + 1) / n) * 100}%` }} />
      </div>
      <p className="muted quiz-count">Pergunta {step + 1} de {n}</p>
      <h2 className="quiz-q">{q.title}</h2>
      {q.kind === 'text' ? (
        <>
          <textarea className="quiz-text" rows={4} maxLength={300} value={texts[q.id] ?? ''} aria-label={q.title} placeholder="Escreva do seu jeito…"
            onChange={(e) => setTexts({ ...texts, [q.id]: e.target.value })} />
          <p className="muted quiz-count">Opcional: essa resposta não muda a sua casa, é só pra gente te conhecer melhor.</p>
          <div className="quiz-actions">
            <button className="btn btn-red" onClick={() => setStep(step + 1)}>{(texts[q.id] ?? '').trim() ? 'Próxima →' : 'Pular →'}</button>
            <button className="linkbtn" onClick={() => setStep(step - 1)} disabled={step === 0}>← Voltar</button>
          </div>
        </>
      ) : (
        <>
          <div className="quiz-answers" role="group" aria-label={q.title}>
            {q.answers.map((a) => (
              <button key={a.id} type="button" className={`quiz-ans${picked[q.id] === a.id ? ' on' : ''}`} aria-pressed={picked[q.id] === a.id}
                onClick={() => { setPicked({ ...picked, [q.id]: a.id }); setStep(step + 1); }}>
                {a.emoji && <span aria-hidden>{a.emoji}</span>}<span>{a.text}</span>
              </button>
            ))}
          </div>
          <div className="quiz-actions">
            <button className="linkbtn" onClick={() => setStep(step - 1)} disabled={step === 0}>← Voltar</button>
            {picked[q.id] && <button className="linkbtn" onClick={() => setStep(step + 1)}>Próxima →</button>}
          </div>
        </>
      )}
    </div>
  );
}
