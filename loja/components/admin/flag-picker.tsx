'use client';
import { useMemo, useState } from 'react';

type C = { code: string; name: string };
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Escolha do país de origem com busca (China, Japão, Estados Unidos...). Envia o código no campo "country". */
export function FlagPicker({ countries, defaultValue = '' }: { countries: C[]; defaultValue?: string }) {
  const [value, setValue] = useState(defaultValue);
  const [q, setQ] = useState('');
  const current = countries.find((c) => c.code === value);
  const list = useMemo(() => {
    const t = norm(q).trim();
    return t ? countries.filter((c) => norm(c.name).includes(t) || c.code.toLowerCase() === t) : countries;
  }, [q, countries]);
  const pick = (code: string) => { setValue(code); setQ(''); };
  return (
    <div className="field flagpick">
      <label htmlFor="flag-search">País de origem (bandeira)</label>
      <input type="hidden" name="country" value={value} />
      <div className="flagpick-now">
        {current ? <><img src={`/flags/${current.code.toLowerCase()}.svg`} alt="" width={36} height={24} className="flag" /> <strong>{current.name}</strong> <button type="button" className="btn btn-sm btn-white" onClick={() => pick('')}>Limpar</button></> : <span className="muted">Nenhum país escolhido</span>}
      </div>
      <input
        id="flag-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar país: China, Japão, Estados Unidos…" autoComplete="off"
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (list[0]) pick(list[0].code); } }}
      />
      <div className="flagpick-list" role="listbox" aria-label="Países">
        {list.map((c) => (
          <button type="button" key={c.code} role="option" aria-selected={c.code === value} className={c.code === value ? 'on' : ''} onClick={() => pick(c.code)}>
            <img src={`/flags/${c.code.toLowerCase()}.svg`} alt="" width={24} height={16} loading="lazy" className="flag" /> {c.name}
          </button>
        ))}
        {!list.length && <p className="muted" style={{ padding: 8 }}>Nenhum país encontrado.</p>}
      </div>
      <small className="muted">A bandeira aparece no cartão do produto, na página do produto e na descrição. Para colocar uma bandeira no meio do texto da descrição, escreva {'{bandeira:JP}'} (troque JP pelo código do país).</small>
    </div>
  );
}
