'use client';
// Depois de pagar, o aviso do Mercado Pago pode levar alguns segundos: recarrega a página do pedido sozinha, algumas vezes.
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export function AutoRefresh({ every = 5000, times = 12 }: { every?: number; times?: number }) {
  const router = useRouter();
  useEffect(() => {
    let n = 0;
    const t = setInterval(() => { if (++n > times) clearInterval(t); else router.refresh(); }, every);
    return () => clearInterval(t);
  }, [router, every, times]);
  return null;
}
