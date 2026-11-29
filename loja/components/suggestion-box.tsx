'use client';
import { useActionState } from 'react';
import { sendSuggestion } from '@/app/actions/public';
import { Feedback } from './forms';

export function SuggestionBox() {
  const [state, action, pending] = useActionState(sendSuggestion, {});
  return (
    <section className="sug" aria-labelledby="sug-title">
      <div>
        <h3 id="sug-title">💡 Caixinha de sugestões</h3>
        <p>Quer um doce que ainda não temos? Viu algo para melhorar no site? Conta pra gente. Pode mandar sem se identificar.</p>
      </div>
      {state.ok ? <Feedback state={state} /> : (
        <form action={action}>
          <label htmlFor="sug-msg" className="sr-only">Sua sugestão</label>
          <textarea id="sug-msg" name="message" required minLength={5} maxLength={1000} placeholder="Escreva aqui sua sugestão..." />
          <div className="sug-row">
            <div><label htmlFor="sug-name" className="sr-only">Seu nome (opcional)</label><input id="sug-name" name="name" maxLength={80} placeholder="Seu nome (opcional)" autoComplete="given-name" /></div>
            <div><label htmlFor="sug-contact" className="sr-only">WhatsApp ou e-mail (opcional)</label><input id="sug-contact" name="contact" maxLength={120} placeholder="WhatsApp ou e-mail, se quiser resposta" autoComplete="off" /></div>
          </div>
          <input name="website" tabIndex={-1} autoComplete="off" className="sr-only" aria-hidden />
          <button className="btn btn-lime" disabled={pending}>{pending ? 'Enviando...' : 'Enviar sugestão'}</button>
          <Feedback state={state} />
        </form>
      )}
    </section>
  );
}
