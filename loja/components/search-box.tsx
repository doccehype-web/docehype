'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { brl } from '@/lib/format';
import { responsive } from '@/lib/img';

type Hit = { slug: string; name: string; image: string; price: number };

export function SearchBox() {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Hit[]>([]);
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const path = usePathname();

  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    if (q.trim().length < 2) { setHits([]); return; }
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal }).then((r) => r.json()).then(setHits).catch(() => {});
    }, 200);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q]);

  return (
    <form className="search" role="search" action="/busca" onSubmit={(e) => { e.preventDefault(); setOpen(false); if (q.trim()) router.push(`/busca?q=${encodeURIComponent(q.trim())}`); }}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
      onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}>
      <label htmlFor="busca" className="sr-only">Buscar produtos</label>
      <input id="busca" name="q" value={q} autoComplete="off" placeholder="Qual doce você quer provar hoje?" onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); }} />
      <button aria-label="Buscar">🔍</button>
      {open && hits.length > 0 && (
        <div className="suggest card">
          {hits.map((h) => (
            <Link key={h.slug} href={`/produtos/${h.slug}`} onClick={() => setOpen(false)}>
              <img {...responsive(h.image, '48px', [160])} alt="" />{h.name}<small>{brl(h.price)}</small>
            </Link>
          ))}
        </div>
      )}
    </form>
  );
}
