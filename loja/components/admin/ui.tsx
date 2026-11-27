import { Children, cloneElement, isValidElement } from 'react';

export function Input({ name, label, hint, ...props }: { name: string; label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="field">
      <label htmlFor={`f-${props.form ?? ''}${name}`}>{label}</label>
      <input id={`f-${props.form ?? ''}${name}`} name={name} {...props} />
      {hint && <small className="muted">{hint}</small>}
    </div>
  );
}
export function Check({ name, label, defaultChecked }: { name: string; label: string; defaultChecked?: boolean }) {
  return <label className="check" style={{ marginBottom: 10 }}><input type="checkbox" name={name} defaultChecked={defaultChecked} /> {label}</label>;
}
export function Stat({ label, value, note, icon }: { label: string; value: React.ReactNode; note?: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="stat card">
      {icon && <i aria-hidden>{icon}</i>}
      <div><span>{label}</span><strong>{value}</strong>{note && <small>{note}</small>}</div>
    </div>
  );
}

type El = React.ReactElement<{ children?: React.ReactNode; 'data-label'?: string }>;

/** No celular cada linha vira um cartão; o nome da coluna acompanha cada valor (data-label). */
export function Table({ head, children, empty }: { head: string[]; children: React.ReactNode; empty?: boolean }) {
  const rows = Children.map(children, (row) => {
    if (!isValidElement(row)) return row;
    const tr = row as El;
    return cloneElement(tr, undefined, ...Children.toArray(tr.props.children).map((cell, i) => (isValidElement(cell) ? cloneElement(cell as El, { 'data-label': head[i] ?? '' }) : cell)));
  });
  return (
    <div className="table-wrap">
      <table className="rtable">
        <thead><tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
        <tbody>{empty ? <tr><td colSpan={head.length} className="muted">Nada por aqui ainda.</td></tr> : rows}</tbody>
      </table>
    </div>
  );
}

/** Data/hora de São Paulo (UTC-3) para <input type="datetime-local">. */
export const toLocalInput = (d: Date | null | undefined) => (d ? new Date(d.getTime() - 3 * 3600_000).toISOString().slice(0, 16) : '');
