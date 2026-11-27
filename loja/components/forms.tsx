'use client';
import Link from 'next/link';
import { useActionState, useEffect } from 'react';
import { MessageCircle } from 'lucide-react';
import { sendContact, sendReview, subscribe, type FormState } from '@/app/actions/public';

export function Feedback({ state }: { state: FormState }) {
  return (
    <div aria-live="polite">
      {state.error && <p className="alert alert-err">{state.error}</p>}
      {state.ok && <p className="alert alert-ok">{state.ok}</p>}
    </div>
  );
}

export function LeadForm({ source = 'newsletter', button = 'Quero novidades' }: { source?: string; button?: string }) {
  const [state, action, pending] = useActionState(subscribe, {});
  // Depois de cadastrar, leva a pessoa para o grupo do WhatsApp do clube (o botão fica como reserva).
  useEffect(() => {
    if (!state.redirect) return;
    const t = setTimeout(() => window.location.assign(state.redirect!), 2200);
    return () => clearTimeout(t);
  }, [state.redirect]);
  if (state.ok) {
    return (
      <>
        <Feedback state={state} />
        {state.redirect && <a className="btn btn-wa btn-block" href={state.redirect} target="_blank" rel="noopener noreferrer"><MessageCircle className="ic" aria-hidden /> Entrar no grupo do WhatsApp</a>}
      </>
    );
  }
  return (
    <form action={action}>
      <input type="hidden" name="source" value={source} />
      <div className="inline-form">
        <input type="email" name="email" required placeholder="seu@email.com" aria-label="Seu e-mail" />
        <button className="btn btn-dark" disabled={pending}>{button}</button>
      </div>
      <label className="check" style={{ marginTop: 10 }}>
        <input type="checkbox" name="consent" required />
        <span>Aceito receber e-mails da Doce Hype. Veja a <Link href="/politicas/politica-de-privacidade">política de privacidade</Link>.</span>
      </label>
      <Feedback state={state} />
    </form>
  );
}

export function ContactForm() {
  const [state, action, pending] = useActionState(sendContact, {});
  if (state.ok) return <Feedback state={state} />;
  return (
    <form action={action}>
      <div className="grid-2">
        <div className="field"><label htmlFor="c-name">Nome</label><input id="c-name" name="name" required /></div>
        <div className="field"><label htmlFor="c-email">E-mail</label><input id="c-email" type="email" name="email" required /></div>
        <div className="field"><label htmlFor="c-phone">Telefone</label><input id="c-phone" name="phone" /></div>
        <div className="field"><label htmlFor="c-subject">Assunto</label><input id="c-subject" name="subject" /></div>
      </div>
      <div className="field"><label htmlFor="c-msg">Mensagem</label><textarea id="c-msg" name="message" required /></div>
      <input name="website" tabIndex={-1} autoComplete="off" className="sr-only" aria-hidden />
      <button className="btn btn-red" disabled={pending}>Enviar mensagem</button>
      <p className="muted" style={{ fontSize: '.82rem', marginTop: 8 }}>Usamos seus dados apenas para responder este contato.</p>
      <Feedback state={state} />
    </form>
  );
}

export function ReviewForm({ productId }: { productId: number }) {
  const [state, action, pending] = useActionState(sendReview, {});
  if (state.ok) return <Feedback state={state} />;
  return (
    <form action={action} className="card pad" style={{ maxWidth: 560 }}>
      <input type="hidden" name="productId" value={productId} />
      <div className="grid-2">
        <div className="field"><label htmlFor="r-name">Seu nome</label><input id="r-name" name="name" required /></div>
        <div className="field"><label htmlFor="r-rating">Nota</label>
          <select id="r-rating" name="rating" defaultValue="5">{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{'★'.repeat(n)} ({n})</option>)}</select>
        </div>
      </div>
      <div className="field"><label htmlFor="r-text">O que achou?</label><textarea id="r-text" name="text" required /></div>
      <button className="btn btn-sm" disabled={pending}>Enviar avaliação</button>
      <Feedback state={state} />
    </form>
  );
}
