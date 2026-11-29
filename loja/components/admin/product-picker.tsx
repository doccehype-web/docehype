'use client';
// Lista de produtos com busca e caixinhas de marcar (envia os ids marcados no campo `productIds`).
import { useId, useState } from 'react';

type P = { id: number; name: string; brand: string };
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function ProductPicker({ products, selected, label = 'Produtos' }: { products: P[]; selected: number[]; label?: string }) {
  const uid = useId();
  const [q, setQ] = useState('');
  const [count, setCount] = useState(selected.length);
  const set = new Set(selected);
  const term = norm(q.trim());
  return (
    <div className="field">
      <label htmlFor={`${uid}-q`}>{label} <small className="muted">({count} marcado{count === 1 ? '' : 's'})</small></label>
      <input id={`${uid}-q`} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar produto por nome ou marca" autoComplete="off" onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} />
      <div className="pk-list" role="group" aria-label={label}
        onChange={(e) => { const box = (e.currentTarget as HTMLElement).querySelectorAll('input:checked').length; setCount(box); }}>
        {products.map((p) => (
          <label key={p.id} className="check" hidden={!!term && !norm(`${p.name} ${p.brand}`).includes(term)}>
            <input type="checkbox" name="productIds" value={p.id} defaultChecked={set.has(p.id)} /> {p.name}{p.brand && <small className="muted"> · {p.brand}</small>}
          </label>
        ))}
        {!products.length && <p className="muted">Nenhum produto cadastrado.</p>}
      </div>
    </div>
  );
}
