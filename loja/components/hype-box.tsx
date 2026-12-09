'use client';
// Monte sua Hype Box: escolhe o tamanho, responde o questionário e coloca no carrinho.
import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Check, ChevronLeft, ChevronRight, ShoppingCart } from 'lucide-react';
import { brl } from '@/lib/format';
import { isOtherOption, modeOf, optionsOf, type BoxMode, type QType } from '@/lib/hypebox-shared';
import type { Choices } from '@/lib/hypebox-pick';
import { getBoxChoices, submitBoxResponse } from '@/app/actions/hypebox';
import { useCart } from './cart';
import { BoxPic } from './hype-box-art';
import { BoxPicker, EMPTY_PICK, PickBar, chosenItems, pickReady, type PickState } from './hype-box-pick';

export type Tier = { id: number; variantId: number; name: string; mode: BoxMode; tagline: string; description: string; includes: string; color: string; image: string; price: number; stock: number };
export type Question = { id: number; tierIds: number[]; title: string; hint: string; type: QType; required: boolean; options: string[] };

export function TierCards({ tiers, onPick, picked }: { tiers: Tier[]; onPick: (id: number) => void; picked: number | null }) {
  return (
    <div className="hb-tiers">
      {tiers.map((t, i) => {
        const out = t.stock <= 0;
        return (
          <article key={t.id} className={`hb-tier card${picked === t.id ? ' on' : ''}${out ? ' out' : ''}`} style={{ ['--tilt' as string]: i % 2 ? '1.2deg' : '-1.2deg' }}>
            {i === 1 && tiers.length > 2 && <span className="hb-pop">Mais pedida</span>}
            <BoxPic image={t.image} color={t.color} className="hb-tier-art" label={`Caixa Hype Box ${t.name}`} />
            <h3>Hype Box {t.name}</h3>
            {t.tagline && <p className="hb-tagline">{t.tagline}</p>}
            <div className="hb-price">{brl(t.price)}</div>
            {t.includes && <p className="hb-includes">{t.includes}</p>}
            {t.description && <p className="hb-desc">{t.description}</p>}
            <button className="btn btn-red btn-block" disabled={out} onClick={() => onPick(t.id)}>{out ? 'Esgotada' : picked === t.id ? 'Escolhida ✓' : 'Quero essa!'}</button>
          </article>
        );
      })}
    </div>
  );
}

export function HypeBoxBuilder({ tiers, questions: allQuestions, gate }: { tiers: Tier[]; questions: Question[]; gate?: React.ReactNode }) {
  const [other, setOther] = useState<Record<number, string>>({}); // texto digitado na opção "Outros"
  const [tierId, setTierId] = useState<number | null>(null);
  const [step, setStep] = useState(0); // 0..total-1 = perguntas; total = escolha de produtos (só Plus/Ultra); depois, a revisão
  const [pick, setPick] = useState<PickState>(EMPTY_PICK);
  const [choices, setChoices] = useState<Choices | null>(null);
  const [loadingChoices, setLoadingChoices] = useState(false);
  const [answers, setAnswers] = useState<Record<number, string[]>>({});
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const cart = useCart();
  const router = useRouter();
  const quiz = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLHeadingElement>(null);
  const tier = tiers.find((t) => t.id === tierId) ?? null;
  // Cada box tem o seu questionário: perguntas de todas as boxes + as do tamanho escolhido.
  const questions = allQuestions.filter((x) => !x.tierIds.length || (tierId != null && x.tierIds.includes(tierId)));
  const total = questions.length;
  const mode = tier ? modeOf(tier.mode) : 'surprise';
  const hasPick = optionsOf(mode).length > 0;
  const choosing = hasPick && step === total;
  const review = step >= total + (hasPick ? 1 : 0);
  const q = questions[step];

  useEffect(() => { if (tier) head.current?.focus({ preventScroll: true }); }, [step, tier]);
  // Ao chegar na escolha de produtos, busca (no servidor) só o que tem em estoque.
  const asked = useRef<number | null>(null); // evita pedir de novo (e entrar em laço) se a busca falhar
  useEffect(() => {
    if (!tier || !choosing || choices || asked.current === tier.id) return;
    asked.current = tier.id;
    setLoadingChoices(true);
    getBoxChoices(tier.id).then((r) => { if (r.choices) setChoices(r.choices); else setError(r.error ?? 'Não foi possível carregar os produtos.'); }).catch(() => setError('Falha de conexão. Tente de novo.')).finally(() => setLoadingChoices(false));
  }, [tier, choosing, choices]);

  const pickTier = (id: number) => {
    setTierId(id); setStep(0); setError(''); setPick(EMPTY_PICK); setChoices(null); asked.current = null;
    setTimeout(() => quiz.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  };
  const value = (id: number) => answers[id] ?? [];
  const toggle = (qq: Question, opt: string) => {
    setError('');
    setAnswers((a) => {
      const cur = a[qq.id] ?? [];
      if (qq.type === 'single') return { ...a, [qq.id]: [opt] };
      return { ...a, [qq.id]: cur.includes(opt) ? cur.filter((o) => o !== opt) : [...cur, opt] };
    });
    // Resposta única avança sozinha (ótimo no celular).
    if (qq.type === 'single' && !isOtherOption(opt)) setTimeout(() => setStep((s) => (s === questions.indexOf(qq) ? s + 1 : s)), 260);
  };
  const ok = (qq: Question) => !qq.required || value(qq.id).some((v) => v.trim());
  const next = () => { if (q && !ok(q)) { setError('Escolha uma opção pra continuar.'); return; } setError(''); setStep((s) => s + 1); };
  const afterPick = () => {
    if (!pick.opt) { setError('Escolha como você quer montar a sua box.'); return; }
    if (!pickReady(mode, pick)) { setError('Escolha o(s) produto(s) da opção, ou volte e escolha a box 100% surpresa.'); return; }
    setError(''); setStep((s) => s + 1);
  };

  /** Junta o que foi digitado na opção "Outros" à própria resposta. */
  const withOther = (id: number, list: string[]) => list.map((v) => (isOtherOption(v) && other[id]?.trim() ? `${v}: ${other[id].trim()}` : v));

  const finish = () => {
    if (!tier) return;
    const missing = questions.find((qq) => !ok(qq));
    if (missing) { setStep(questions.indexOf(missing)); setError(`Falta responder: ${missing.title}`); return; }
    setError('');
    start(async () => {
      const r = await submitBoxResponse({ tierId: tier.id, answers: Object.fromEntries(Object.entries(answers).map(([k, v]) => [k, withOther(Number(k), v)])), pick: hasPick ? { option: pick.opt, items: pick.items.filter((x): x is number => !!x), soda: pick.soda } : null });
      if (r.error || !r.token || !r.variantId) { setError(r.error ?? 'Não foi possível salvar suas respostas. Tente de novo.'); return; }
      cart.add(r.variantId, 1, { name: r.name ?? `Hype Box ${tier.name}`, price: r.price ?? tier.price }, r.token);
      router.push('/carrinho');
    });
  };

  return (
    <>
      <TierCards tiers={tiers} onPick={pickTier} picked={tierId} />
      <div ref={quiz} id="monte" className="hb-quiz-anchor">
        {tier && gate}
        {tier && !gate && (
          <section className="hb-quiz card" aria-label="Questionário da Hype Box">
            <header className="hb-quiz-head">
              <BoxPic image={tier.image} color={tier.color} className="hb-mini" />
              <div>
                <strong>Hype Box {tier.name}</strong>
                <span>{brl(tier.price)}</span>
                <button type="button" className="linkbtn" onClick={() => { setTierId(null); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>trocar tamanho</button>
              </div>
            </header>

            {!review && !choosing && q && (
              <>
                <div className="hb-progress" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={step + 1} aria-label="Progresso do questionário">
                  <i style={{ width: `${((step + 1) / (total + (hasPick ? 2 : 1))) * 100}%` }} />
                </div>
                <p className="hb-step">Pergunta {step + 1} de {total}</p>
                <h2 ref={head} tabIndex={-1} className="hb-q">{q.title}</h2>
                {q.hint && <p className="hb-hint">{q.hint}</p>}
                {q.type === 'text' ? (
                  <textarea className="hb-text" rows={4} maxLength={400} value={value(q.id)[0] ?? ''} onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: [e.target.value] }))} placeholder="Escreva aqui..." aria-label={q.title} />
                ) : (
                  <div className="hb-options" role={q.type === 'single' ? 'radiogroup' : 'group'} aria-label={q.title}>
                    {q.options.map((o) => {
                      const on = value(q.id).includes(o);
                      return (
                        <button key={o} type="button" className={`hb-opt${on ? ' on' : ''}`} role={q.type === 'single' ? 'radio' : 'checkbox'} aria-checked={on} onClick={() => toggle(q, o)}>
                          <span className="hb-tick" aria-hidden>{on && <Check size={16} strokeWidth={4} />}</span>{o}
                        </button>
                      );
                    })}
                  </div>
                )}
                {q.type !== 'text' && value(q.id).some(isOtherOption) && (
                  <input className="hb-text" maxLength={100} value={other[q.id] ?? ''} onChange={(e) => setOther((o) => ({ ...o, [q.id]: e.target.value }))} placeholder="Qual? Escreva aqui..." aria-label={`${q.title}: outros`} style={{ width: '100%' }} />
                )}
                {error && <p className="alert alert-err" role="alert">{error}</p>}
                <div className="hb-nav">
                  <button type="button" className="btn btn-white" disabled={step === 0} onClick={() => { setError(''); setStep((s) => s - 1); }}><ChevronLeft size={18} aria-hidden /> Voltar</button>
                  <button type="button" className="btn btn-red" onClick={next}>{step === total - 1 && !hasPick ? 'Revisar' : q.required || value(q.id).length ? 'Próxima' : 'Pular'} <ChevronRight size={18} aria-hidden /></button>
                </div>
              </>
            )}

            {choosing && (
              <>
                <div className="hb-progress" role="progressbar" aria-valuemin={1} aria-valuemax={total + 2} aria-valuenow={total + 1} aria-label="Progresso"><i style={{ width: `${((total + 1) / (total + 2)) * 100}%` }} /></div>
                <p className="hb-step">Monte a sua box</p>
                <h2 ref={head} tabIndex={-1} className="hb-q">Como você quer montar a sua Hype Box?</h2>
                <p className="hb-hint">Escolha alguns produtos ou deixe tudo na mão da gente. Tudo que você escolher faz parte do valor da box, e o que sobrar vira surpresa feita pelo seu gosto.</p>
                <BoxPicker mode={mode} price={tier.price} choices={choices} state={pick} onChange={(s) => { setError(''); setPick(s); }} loading={loadingChoices} error={error} />
                <div className="hb-nav">
                  <button type="button" className="btn btn-white" onClick={() => { setError(''); setStep(Math.max(0, total - 1)); }} disabled={!total}><ChevronLeft size={18} aria-hidden /> Voltar</button>
                  <button type="button" className="btn btn-red" onClick={afterPick}>Revisar <ChevronRight size={18} aria-hidden /></button>
                </div>
              </>
            )}

            {review && (
              <>
                <div className="hb-progress" aria-hidden><i style={{ width: '100%' }} /></div>
                <h2 ref={head} tabIndex={-1} className="hb-q">Tudo certo? Confere aí 👀</h2>
                <p className="hb-hint">É com base nestas respostas que a gente monta a sua box. Você paga normalmente no carrinho.</p>
                <dl className="hb-review">
                  {questions.map((qq, i) => (
                    <div key={qq.id}>
                      <dt>{qq.title}</dt>
                      <dd>{withOther(qq.id, value(qq.id)).filter(Boolean).join(', ') || <em>sem resposta</em>} <button type="button" className="linkbtn" onClick={() => { setStep(i); setError(''); }}>editar</button></dd>
                    </div>
                  ))}
                </dl>
                {hasPick && (
                  <div className="hb-review-pick">
                    <strong>Sua escolha: {optionsOf(mode).find((o) => o.id === pick.opt)?.title ?? '—'}</strong> <button type="button" className="linkbtn" onClick={() => { setStep(total); setError(''); }}>editar</button>
                    <PickBar price={tier.price} items={chosenItems(mode, pick, choices)} compact />
                  </div>
                )}
                {error && <p className="alert alert-err" role="alert">{error}</p>}
                <div className="hb-nav">
                  <button type="button" className="btn btn-white" onClick={() => setStep(Math.max(0, total - (hasPick ? 0 : 1)))} disabled={!total && !hasPick}><ChevronLeft size={18} aria-hidden /> Voltar</button>
                  <button type="button" className="btn btn-red" onClick={finish} disabled={pending}><ShoppingCart size={18} aria-hidden /> {pending ? 'Salvando...' : `Colocar no carrinho · ${brl(tier.price)}`}</button>
                </div>
              </>
            )}
          </section>
        )}
      </div>
    </>
  );
}
