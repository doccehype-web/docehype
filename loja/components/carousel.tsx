'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

export type Slide = { id: number; image: string; alt: string; link: string; slotImage: string; slotX: number; slotY: number; slotSize: number; slotH: number };

export function Carousel({ slides }: { slides: Slide[] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const touch = useRef(0);
  const n = slides.length;
  const go = (k: number) => setI((k + n) % n);

  useEffect(() => {
    if (paused || n < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setTimeout(() => setI((v) => (v + 1) % n), 5500);
    return () => clearTimeout(t);
  }, [i, paused, n]);

  if (!n) return null;
  return (
    <div className="carousel" aria-roledescription="carrossel" aria-label="Destaques"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => { const d = e.changedTouches[0].clientX - touch.current; if (Math.abs(d) > 45) go(i + (d < 0 ? 1 : -1)); }}>
      <div className="slides" style={{ transform: `translateX(-${i * 100}%)` }}>
        {slides.map((s, k) => (
          <Link key={s.id} href={s.link} className="slide" aria-hidden={k !== i} tabIndex={k === i ? 0 : -1}>
            <img src={s.image} alt={s.alt} width={1884} height={835} loading={k === 0 ? 'eager' : 'lazy'} fetchPriority={k === 0 ? 'high' : 'auto'} />
            {s.slotImage && <img className="slot" src={s.slotImage} alt="" loading="lazy" style={{ left: `${s.slotX}%`, top: `${s.slotY}%`, width: `${s.slotSize}%`, height: `${s.slotH}%` }} />}
          </Link>
        ))}
      </div>
      {n > 1 && (
        <>
          <button className="carousel-btn prev" onClick={() => go(i - 1)} aria-label="Banner anterior">❮</button>
          <button className="carousel-btn next" onClick={() => go(i + 1)} aria-label="Próximo banner">❯</button>
          <div className="dots">{slides.map((s, k) => <button key={s.id} onClick={() => go(k)} aria-current={k === i} aria-label={`Banner ${k + 1}`} />)}</div>
        </>
      )}
    </div>
  );
}
