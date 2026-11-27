'use client';
import { useEffect, useState } from 'react';
import type { Quote } from '@/lib/pricing';
import { useCart } from './cart';

export function useQuote(method?: string) {
  const { lines, coupon, cep, shippingId, ready, setShippingId } = useCart();
  const [quote, setQuote] = useState<Quote | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!ready) return;
    const ctrl = new AbortController();
    setLoading(true);
    fetch('/api/quote', { method: 'POST', signal: ctrl.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: lines, coupon, cep, shippingId, method }) })
      .then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error); return j as Quote; })
      .then((q) => {
        setQuote(q); setError(''); setLoading(false);
        // seleciona a opção de envio mais barata quando nenhuma válida estiver marcada
        if (q.shippingOptions.length && !q.shippingId) setShippingId(q.shippingOptions[0].id);
      })
      .catch((e) => { if (e.name !== 'AbortError') { setError(e.message || 'Erro ao calcular.'); setLoading(false); } });
    return () => ctrl.abort();
  }, [lines, coupon, cep, shippingId, method, ready, tick, setShippingId]);

  return { quote, loading: loading || !ready, error, refresh: () => setTick((v) => v + 1) };
}
