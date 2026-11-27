'use client';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { CircleCheck, Menu, Printer, TriangleAlert, X } from 'lucide-react';

type NavItem = { href: string; label: string; badge: number; icon: React.ReactNode };

/** Menu lateral. No celular vira uma gaveta aberta pelo botão do topo. */
export function AdminSidebar({ logo, groups, children }: { logo: React.ReactNode; groups: { title: string; items: NavItem[] }[]; children: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const active = (href: string) => (href === '/admin' ? path === href : path === href || path.startsWith(`${href}/`));
  const current = groups.flatMap((g) => g.items).find((i) => active(i.href));
  const pending = groups.flatMap((g) => g.items).reduce((n, i) => n + i.badge, 0);
  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [open]);
  return (
    <>
      <div className="adm-top">
        <button onClick={() => setOpen(true)} aria-expanded={open} aria-label="Abrir menu"><Menu className="ic" aria-hidden />{pending > 0 && <i />}</button>
        <strong>{current?.label ?? 'Painel'}</strong>
      </div>
      {open && <div className="adm-scrim" onClick={() => setOpen(false)} />}
      <aside className={`adm-side${open ? ' open' : ''}`}>
        <button className="adm-close" onClick={() => setOpen(false)} aria-label="Fechar menu"><X className="ic" aria-hidden /></button>
        {logo}
        <nav aria-label="Painel">
          {groups.map((g) => (
            <div key={g.title}>
              <small>{g.title}</small>
              {g.items.map((i) => (
                <Link key={i.href} href={i.href} aria-current={active(i.href) ? 'page' : undefined}>
                  {i.icon}<span>{i.label}</span>{i.badge > 0 && <b>{i.badge}</b>}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        {children}
      </aside>
    </>
  );
}

export function Flash() {
  const q = useSearchParams();
  const ok = q.get('ok'), erro = q.get('erro');
  return (
    <div aria-live="polite">
      {ok && <p className="alert alert-ok"><CircleCheck className="ic" aria-hidden /> {ok.slice(0, 200)}</p>}
      {erro && <p className="alert alert-err"><TriangleAlert className="ic" aria-hidden /> {erro.slice(0, 300)}</p>}
    </div>
  );
}

/** Botão que pede confirmação antes de uma ação destrutiva. */
export function ConfirmButton({ message, children, className = 'btn btn-sm btn-white' }: { message: string; children: React.ReactNode; className?: string }) {
  return <button className={className} onClick={(e) => { if (!window.confirm(message)) e.preventDefault(); }}>{children}</button>;
}

export function PrintButton() {
  return <button className="btn btn-sm" onClick={() => window.print()}><Printer className="ic" aria-hidden /> Imprimir</button>;
}
