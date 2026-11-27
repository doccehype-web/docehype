'use client';
import { useState } from 'react';
import { brl } from '@/lib/format';
import { useCart } from './cart';

export const maskCep = (v: string) => v.replace(/\D/g, '').slice(0, 8).replace(/^(\d{5})(\d)/, '$1-$2');

export function CepCalculator({ variantId }: { variantId: number }) {
  const { cep, setCep } = useCart();
  const [options, setOptions] = useState<{ id: number; name: string; price: number; days: number }[] | null>(null);
  const [loading, setLoading] = useState(false);
  async function calc(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const r = await fetch('/api/quote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: [{ variantId, qty: 1 }], cep }) });
      setOptions((await r.json()).shippingOptions ?? []);
    } catch { setOptions([]); }
    setLoading(false);
  }
  return (
    <form onSubmit={calc}>
      <label htmlFor="cep-calc">🚚 Calcule o frete</label>
      <div style={{ display: 'flex', gap: 10 }}>
        <input id="cep-calc" inputMode="numeric" placeholder="00000-000" value={cep} onChange={(e) => { setCep(maskCep(e.target.value)); setOptions(null); }} />
        <button className="btn btn-sm" disabled={loading || cep.length < 9}>{loading ? '...' : 'Calcular'}</button>
      </div>
      <div aria-live="polite">
        {options?.length === 0 && <p style={{ marginTop: 8 }}>Não encontramos envio para esse CEP (ou o produto está esgotado).</p>}
        {options?.map((o) => <div className="sumrow" key={o.id}><span>{o.name} · até {o.days} dias úteis</span><strong>{o.price ? brl(o.price) : 'Grátis'}</strong></div>)}
      </div>
    </form>
  );
}
