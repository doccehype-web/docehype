'use client';
// Hype Box Plus e Ultra: depois do questionário o cliente escolhe a opção da box e os produtos (só o que tem em estoque).
// A barra mostra, em tempo real, quanto do valor da box vai para as escolhas e quanto fica reservado para a surpresa.
import { Check } from 'lucide-react';
import { brl } from '@/lib/format';
import { responsive } from '@/lib/img';
import { SODA_PRICE, optionsOf, pickTotals, type BoxMode, type PickItem } from '@/lib/hypebox-shared';
import type { Choices } from '@/lib/hypebox-pick';

export type PickState = { opt: string; items: (number | null)[]; soda: number | null };
export const EMPTY_PICK: PickState = { opt: '', items: [], soda: null };
const COLORS = ['#7b4fc4', '#e5533d', '#2fae85', '#e8993f'];
const SODA_COLOR = '#3a9bf0', SURPRISE_COLOR = '#f2b441';

/** Itens escolhidos (na ordem das vagas, depois o refrigerante), prontos para a barra e para o resumo. */
export function chosenItems(mode: BoxMode, state: PickState, choices: Choices | null): PickItem[] {
  const opt = optionsOf(mode).find((o) => o.id === state.opt);
  if (!opt || !choices) return [];
  const out: PickItem[] = [];
  opt.slots.forEach((slot, i) => {
    const id = state.items[i];
    const it = id ? choices[slot.kind].find((x) => x.v === id) : undefined;
    if (it) out.push(it);
  });
  const soda = state.soda ? choices.refrigerante.find((x) => x.v === state.soda) : undefined;
  if (soda) out.push(soda);
  return out;
}
/** Falta escolher algo obrigatório? (as vagas da opção; refrigerante é sempre opcional) */
export const pickReady = (mode: BoxMode, state: PickState) => {
  const opt = optionsOf(mode).find((o) => o.id === state.opt);
  return !!opt && opt.slots.every((_, i) => !!state.items[i]);
};

export function PickBar({ price, items, compact }: { price: number; items: PickItem[]; compact?: boolean }) {
  const t = pickTotals(price, items);
  const seg = items.map((it, i) => ({ key: `${it.v}`, label: it.kind === 'refrigerante' ? 'Refrigerante' : it.kind === 'energetico' ? 'Energético' : it.name, value: it.kind === 'refrigerante' ? SODA_PRICE : it.price, color: it.kind === 'refrigerante' ? SODA_COLOR : COLORS[i % COLORS.length] }));
  return (
    <div className={`hb-pickbar${compact ? ' compact' : ''}`} aria-live="polite">
      <h3>Como está ficando sua Box?</h3>
      <div className="hb-bar" role="img" aria-label={`Escolhas ${brl(t.chosen)} e surpresas ${brl(t.surprise)} de ${brl(price)}`}>
        {seg.map((s) => <i key={s.key} style={{ width: `${(s.value / price) * 100}%`, background: s.color }} />)}
        <i style={{ flex: 1, background: SURPRISE_COLOR }} />
      </div>
      <ul className="hb-legend">
        {seg.map((s) => <li key={s.key}><span><b style={{ background: s.color }} />{s.label}</span><strong>{brl(s.value)}</strong></li>)}
        <li><span><b style={{ background: SURPRISE_COLOR }} />Produtos surpresa</span><strong>{brl(t.surprise)}</strong></li>
      </ul>
      <div className="hb-split">
        <div><small>Suas escolhas</small><strong>{brl(t.chosen)}</strong></div>
        <div><small>🎁 Suas surpresas</small><strong className="ok">{brl(t.surprise)}</strong></div>
      </div>
      <p className="hb-note">🎁 {t.surprise > 0 ? <>Ainda temos <strong>{brl(t.surprise)}</strong> para te surpreender com sabores escolhidos especialmente para você!</> : 'Todo o valor da box está nas suas escolhas.'}</p>
    </div>
  );
}

function Grid({ list, selected, taken, onPick, empty }: { list: PickItem[]; selected: number | null; taken: (number | null)[]; onPick: (v: number | null) => void; empty: string }) {
  if (!list.length) return <p className="muted">{empty}</p>;
  return (
    <div className="hb-grid" role="radiogroup">
      {list.map((it, idx) => {
        const on = selected === it.v, blocked = !on && taken.includes(it.v);
        return (
          <button key={it.v} type="button" role="radio" aria-checked={on} disabled={blocked} className={`hb-prod${on ? ' on' : ''}`} onClick={() => onPick(on ? null : it.v)}>
            {on && <span className="hb-prod-ok" aria-hidden><Check size={14} strokeWidth={4} /></span>}
            {it.image ? <img {...responsive(it.image, '120px', [160, 240])} alt="" loading={idx < 12 ? undefined : 'lazy'} width={120} height={120} /> : <span className="hb-prod-ph" aria-hidden>🍬</span>}
            <span className="hb-prod-name">{it.name}</span>
            <span className="hb-prod-price">{brl(it.kind === 'refrigerante' ? SODA_PRICE : it.price)}</span>
          </button>
        );
      })}
    </div>
  );
}

export function BoxPicker({ mode, price, choices, state, onChange, loading, error }: { mode: BoxMode; price: number; choices: Choices | null; state: PickState; onChange: (s: PickState) => void; loading: boolean; error: string }) {
  const options = optionsOf(mode);
  const opt = options.find((o) => o.id === state.opt);
  const items = chosenItems(mode, state, choices);
  return (
    <>
      <div className="hb-options hb-optcards" role="radiogroup" aria-label="Como você quer montar a sua box">
        {options.map((o) => {
          const on = state.opt === o.id;
          return (
            <button key={o.id} type="button" role="radio" aria-checked={on} className={`hb-opt hb-optcard${on ? ' on' : ''}`} onClick={() => onChange({ opt: o.id, items: [], soda: null })}>
              <span className="hb-tick" aria-hidden>{on && <Check size={16} strokeWidth={4} />}</span>
              <span><strong>{o.title}</strong><small>{o.desc}</small></span>
            </button>
          );
        })}
      </div>

      {loading && <p className="muted" role="status">Buscando os produtos em estoque…</p>}
      {error && <p className="alert alert-err" role="alert">{error}</p>}

      {opt && opt.slots.length > 0 && choices && (
        <>
          {opt.slots.map((slot, i) => (
            <fieldset key={i} className="hb-slot">
              <legend>{slot.label}</legend>
              <Grid list={choices[slot.kind]} selected={state.items[i] ?? null} taken={[...state.items, state.soda]} empty="Nenhum produto disponível nesta faixa agora. Escolha a box 100% surpresa." onPick={(v) => { const next = [...state.items]; next[i] = v; onChange({ ...state, items: next }); }} />
            </fieldset>
          ))}
          {opt.soda && (
            <fieldset className="hb-slot">
              <legend>Refrigerante opcional · {brl(SODA_PRICE)}</legend>
              <button type="button" className={`hb-nosoda${state.soda ? '' : ' on'}`} onClick={() => onChange({ ...state, soda: null })}>{state.soda ? 'Sem refrigerante' : '✓ Sem refrigerante'}</button>
              <Grid list={choices.refrigerante} selected={state.soda} taken={state.items} empty="Nenhum refrigerante em estoque agora." onPick={(v) => onChange({ ...state, soda: v })} />
            </fieldset>
          )}
        </>
      )}
      {opt && <PickBar price={price} items={items} />}
    </>
  );
}
