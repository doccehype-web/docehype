'use client';
// Valor que vira campo com 2 cliques (1 toque no celular). Enter ou clicar fora salva; Esc cancela.
import { useEffect, useRef, useState, useTransition } from 'react';
import { quickEdit, type QuickField } from '@/app/actions/quick-edit';

export function QuickCell({ field, id, value, label, children }: { field: QuickField; id: number; value: string; label: string; children: React.ReactNode }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const cancelled = useRef(false);

  useEffect(() => { if (editing) input.current?.select(); }, [editing]);

  const open = () => { cancelled.current = false; setDraft(value); setError(''); setEditing(true); };
  const save = () => {
    if (cancelled.current || pending) return;
    if (draft.trim() === value) { setEditing(false); return; }
    start(async () => {
      try {
        const r = await quickEdit(field, id, draft);
        if (r.error) setError(r.error); else setEditing(false);
      } catch { setError('Falha de conexão. Tente de novo.'); }
    });
  };

  if (!editing) {
    return (
      <span className="qedit" role="button" tabIndex={0} title="2 cliques para editar" aria-label={`Editar ${label}`}
        onDoubleClick={open} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); open(); } }}
        onPointerUp={(e) => { if (e.pointerType === 'touch') open(); }}>
        {children}
      </span>
    );
  }
  return (
    <span className="qedit-box">
      <input ref={input} value={draft} disabled={pending} aria-label={label}
        inputMode={field === 'price' ? 'decimal' : field === 'stock' ? 'numeric' : 'text'}
        size={field === 'name' ? 34 : field === 'brand' ? 14 : 8}
        onChange={(e) => setDraft(e.target.value)} onBlur={save}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); save(); }
          if (e.key === 'Escape') { cancelled.current = true; setEditing(false); }
        }} />
      {pending && <small className="muted"> salvando…</small>}
      {error && <small className="qedit-err" role="alert">{error}</small>}
    </span>
  );
}
