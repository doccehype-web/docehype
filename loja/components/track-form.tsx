'use client';
import { useActionState } from 'react';
import { trackOrder } from '@/app/actions/track';
import { Feedback } from './forms';

export function TrackForm() {
  const [state, action, pending] = useActionState(trackOrder, {});
  return (
    <form action={action} className="card pad" style={{ maxWidth: 460, margin: '0 auto' }}>
      <h1 style={{ fontSize: '1.7rem', marginBottom: 10 }}>Rastrear pedido</h1>
      <p className="muted" style={{ marginBottom: 14 }}>Digite o número do pedido (está no e-mail de confirmação, começa com DH) e o e-mail ou CPF usado na compra.</p>
      <div className="field"><label htmlFor="tr-c">Número do pedido</label><input id="tr-c" name="code" placeholder="DH1A2B3C4D" required autoCapitalize="characters" autoComplete="off" /></div>
      <div className="field"><label htmlFor="tr-w">E-mail ou CPF da compra</label><input id="tr-w" name="who" required autoComplete="email" /></div>
      <button className="btn btn-red btn-block" disabled={pending}>{pending ? 'Buscando...' : 'Ver meu pedido'}</button>
      <Feedback state={state} />
    </form>
  );
}
