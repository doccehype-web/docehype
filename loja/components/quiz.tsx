'use client';
// Quiz passo a passo: uma pergunta por tela, barra de progresso, voltar, e um passo final opcional com nome e e-mail.
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { submitQuiz } from '@/app/actions/quiz';

type Q = { id: number; title: string; kind: string; answers: { id: number; text: string; emoji: string }[] };

export function Quiz({ questions, button }: { questions: Q[]; button: string }) {
  const router = useRouter();
  const [step, setStep] = useState(-1); // -1 = início, 0..n-1 = perguntas, n = contato
  const [picked, setPicked] = useState<Record<number, number>>({});
  const [texts, setTexts] = useState<Record<number, string>>({}); // perguntas digitadas (não valem pontos)
  const [f, setF] = useState({ name: '', email: '', consent: false, website: '' });
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const n = questions.length;

  async function finish(withContact: boolean) {
    setError(''); setSending(true);
    try {
      const r = await submitQuiz({ answers: Object.values(picked), texts: Object.fromEntries(Object.entries(texts).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v)), ...(withContact ? { name: f.name, email: f.email, consent: f.consent } : {}), website: f.website });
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
        <p style={{ margin: '8px 0 16px' }}>Quer guardar o seu resultado e receber novidades da Hype? É opcional: você também pode ver a sua casa agora, sem deixar nada.</p>
        <div className="field"><label htmlFor="qz-name">Seu nome (opcional)</label><input id="qz-name" value={f.name} maxLength={80} autoComplete="given-name" onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <div className="field"><label htmlFor="qz-mail">Seu e-mail (opcional)</label><input id="qz-mail" type="email" value={f.email} maxLength={120} autoComplete="email" onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
        <input name="website" tabIndex={-1} autoComplete="off" className="sr-only" aria-hidden value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} />
        {f.email && (
          <label className="check" style={{ marginBottom: 12 }}>
            <input type="checkbox" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} />
            <span>Aceito receber e-mails da Doce Hype. Veja a <Link href="/politicas/politica-de-privacidade">política de privacidade</Link>.</span>
          </label>
        )}
        {error && <p className="alert alert-err" role="alert">{error}</p>}
        <div className="quiz-actions">
          <button className="btn btn-red" disabled={sending} onClick={() => finish(true)}>{sending ? 'Calculando…' : 'Ver minha casa'}</button>
          <button className="btn btn-cream" disabled={sending} onClick={() => finish(false)}>Pular e ver agora</button>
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
