'use client';
// Faixa que rola para os lados, com setas no computador (no celular o dedo já rola).
// As setas só aparecem quando há conteúdo escondido de cada lado e somem quando chega na ponta.
import { useCallback, useEffect, useRef, useState } from 'react';

type Props = { as?: 'div' | 'ul'; className?: string; variant?: 'nav' | 'shelf'; label: string; children: React.ReactNode };

export function HScroll({ as: Tag = 'div', className, variant = 'shelf', label, children }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const Comp = Tag as 'div';
  const [edge, setEdge] = useState({ prev: false, next: false });

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setEdge({ prev: el.scrollLeft > 4, next: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    measure();
    el.addEventListener('scroll', measure, { passive: true });
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => { el.removeEventListener('scroll', measure); ro.disconnect(); };
  }, [measure]);

  const go = (dir: 1 | -1) => {
    const el = ref.current;
    if (!el) return;
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ left: dir * Math.max(240, el.clientWidth * 0.8), behavior: smooth ? 'smooth' : 'auto' });
  };

  return (
    <div className={`hs hs-${variant}`}>
      {edge.prev && <button type="button" className="hs-btn hs-prev" onClick={() => go(-1)} aria-label={`${label}: voltar`}>‹</button>}
      <Comp ref={ref} className={className} tabIndex={0} aria-label={label}>{children}</Comp>
      {edge.next && <button type="button" className="hs-btn hs-next" onClick={() => go(1)} aria-label={`${label}: avançar`}>›</button>}
    </div>
  );
}
