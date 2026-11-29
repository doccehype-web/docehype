'use client';
// Pop-up de saída: só aparece quando a pessoa está indo embora da página.
// Computador: o mouse sai pela parte de cima da janela (vai fechar a aba ou trocar de endereço).
// Celular: rolagem rápida para o topo, depois de ter descido bastante (gesto típico de quem vai sair).
// Aparece no máximo uma vez a cada 7 dias e nunca no carrinho, checkout, pedido e conta.
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';

export type PopupProps = { title: string; text: string; button: string; waMessage: string; whatsapp: string; coupon: string; couponText: string };

const KEY = 'dh_exit_popup';
const DAYS = 7;
const QUIET = ['/carrinho', '/checkout', '/pedido', '/conta', '/rastreio'];

export function ExitPopup(p: PopupProps) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const shown = useRef(false);
  const btn = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (shown.current || QUIET.some((q) => path.startsWith(q))) return;
    try { if (Date.now() - Number(localStorage.getItem(KEY) || 0) < DAYS * 86_400_000) return; } catch { /* sem armazenamento: segue */ }
    const born = Date.now();
    const fire = () => {
      // Espera uns segundos de navegação: quem acabou de chegar não está "saindo".
      if (shown.current || Date.now() - born < 6000) return;
      shown.current = true;
      try { localStorage.setItem(KEY, String(Date.now())); } catch { /* ignora */ }
      setOpen(true);
    };
    const onLeave = (e: MouseEvent) => { if (e.clientY <= 0 && !e.relatedTarget) fire(); };
    let lastY = window.scrollY, lastT = Date.now(), maxY = 0;
    const onScroll = () => {
      const y = window.scrollY, t = Date.now();
      maxY = Math.max(maxY, y);
      // subiu mais de 400 px em menos de meio segundo, tendo descido pelo menos 1,5 tela
      if (window.matchMedia('(pointer: coarse)').matches && lastY - y > 400 && t - lastT < 500 && maxY > window.innerHeight * 1.5 && y < window.innerHeight) fire();
      lastY = y; lastT = t;
    };
    document.addEventListener('mouseout', onLeave);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { document.removeEventListener('mouseout', onLeave); window.removeEventListener('scroll', onScroll); };
  }, [path]);

  useEffect(() => {
    if (!open) return;
    btn.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;
  const href = `https://wa.me/${p.whatsapp}?text=${encodeURIComponent(p.waMessage)}`;
  return (
    <div className="xp-back" onClick={() => setOpen(false)}>
      <div className="xp card" role="dialog" aria-modal="true" aria-labelledby="xp-title" onClick={(e) => e.stopPropagation()}>
        <button className="xp-close" onClick={() => setOpen(false)} aria-label="Fechar">×</button>
        <h2 id="xp-title">{p.title}</h2>
        {p.text && <p>{p.text}</p>}
        {p.coupon && (
          <div className="xp-coupon">
            <span>{p.couponText}</span>
            <button type="button" onClick={() => { void navigator.clipboard?.writeText(p.coupon).then(() => setCopied(true)).catch(() => undefined); }} aria-label={`Copiar o cupom ${p.coupon}`}>
              <strong>{p.coupon}</strong> <small>{copied ? 'copiado ✓' : 'toque para copiar'}</small>
            </button>
          </div>
        )}
        <a ref={btn} className="btn btn-lime btn-block" href={href} target="_blank" rel="noopener" onClick={() => setOpen(false)}>💬 {p.button}</a>
        <button className="xp-no" onClick={() => setOpen(false)}>Agora não</button>
      </div>
    </div>
  );
}
