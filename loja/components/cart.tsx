'use client';
// Carrinho no navegador: guarda apenas ids e quantidades. Preços vêm sempre do servidor.
import Link from 'next/link';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { track } from './tracking';

export type Line = { variantId: number; qty: number; box?: string }; // box = ficha do questionário da Hype Box
type CartCtx = {
  lines: Line[]; ready: boolean; count: number; coupon: string; cep: string; shippingId: number | null;
  add: (variantId: number, qty?: number, info?: { name: string; price: number }, box?: string) => void;
  setQty: (variantId: number, qty: number) => void; clear: () => void;
  setCoupon: (c: string) => void; setCep: (c: string) => void; setShippingId: (n: number | null) => void;
};
const Ctx = createContext<CartCtx | null>(null);
export const useCart = () => useContext(Ctx)!;
const KEY = 'dh_cart_v1';
const TOKEN_KEY = 'dh_cart_token'; // identifica o carrinho salvo no servidor (recuperação de carrinho)

export function cartToken(create = false) {
  try {
    let t = localStorage.getItem(TOKEN_KEY) ?? '';
    if (!t && create) {
      t = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(TOKEN_KEY, t);
    }
    return t;
  } catch { return ''; }
}
const setToken = (t: string) => { try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); } catch { /* ignora */ } };

/** Guarda o carrinho no servidor. Medição/recuperação: se falhar, a compra segue normal. */
export function saveCart(items: Line[], contact: { email?: string; name?: string; phone?: string; stage?: 'checkout' | 'pagamento' } = {}) {
  const token = cartToken(items.length > 0);
  if (token) fetch('/api/cart', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, items, ...contact }), keepalive: true }).catch(() => {});
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState({ lines: [] as Line[], coupon: '', cep: '', shippingId: null as number | null });
  const [ready, setReady] = useState(false);
  const [toast, setToast] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    const load = () => {
      try {
        const s = JSON.parse(localStorage.getItem(KEY) || 'null');
        if (s && Array.isArray(s.lines)) setState((cur) => ({ ...cur, ...s }));
      } catch { /* armazenamento indisponível */ }
    };
    load();
    // Voltou pelo link do lembrete: traz o carrinho guardado.
    const url = new URL(window.location.href);
    const back = url.searchParams.get('recuperar');
    if (back) {
      url.searchParams.delete('recuperar');
      window.history.replaceState(null, '', url.pathname + url.search);
      fetch(`/api/cart?token=${encodeURIComponent(back)}`).then((r) => r.json()).then((j) => {
        if (!Array.isArray(j.items) || !j.items.length) return;
        setToken(back);
        setState((cur) => ({ ...cur, lines: j.items }));
      }).catch(() => {});
    }
    setReady(true);
    const sync = (e: StorageEvent) => { if (e.key === KEY) load(); };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  useEffect(() => {
    if (ready) try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignora */ }
  }, [state, ready]);
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => saveCart(state.lines), 1500);
    return () => clearTimeout(t);
  }, [state.lines, ready]);

  const add = useCallback((variantId: number, qty = 1, info?: { name: string; price: number }, box?: string) => {
    setState((s) => {
      // Cada Hype Box é uma linha própria (tem o seu questionário); produto comum soma quantidade.
      if (box) return { ...s, lines: [...s.lines.filter((l) => l.box !== box), { variantId, qty: 1, box }] };
      const has = s.lines.some((l) => l.variantId === variantId && !l.box);
      return { ...s, lines: has ? s.lines.map((l) => (l.variantId === variantId && !l.box ? { ...l, qty: Math.min(99, l.qty + qty) } : l)) : [...s.lines, { variantId, qty }] };
    });
    setToast(info?.name ?? 'Produto');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(''), 4000);
    if (info) track('add_to_cart', { value: info.price * qty, items: [{ id: variantId, name: info.name, price: info.price, qty }] });
  }, []);
  const setQty = useCallback((variantId: number, qty: number) => {
    setState((s) => ({ ...s, lines: qty <= 0 ? s.lines.filter((l) => l.variantId !== variantId) : s.lines.map((l) => (l.variantId === variantId ? { ...l, qty: Math.min(99, qty) } : l)) }));
  }, []);
  const clear = useCallback(() => { setToken(''); setState((s) => ({ ...s, lines: [], coupon: '', shippingId: null })); }, []);
  const setCoupon = useCallback((coupon: string) => setState((s) => ({ ...s, coupon })), []);
  const setCep = useCallback((cep: string) => setState((s) => ({ ...s, cep })), []);
  const setShippingId = useCallback((shippingId: number | null) => setState((s) => ({ ...s, shippingId })), []);

  const value = useMemo(() => ({ ...state, ready, count: state.lines.reduce((n, l) => n + l.qty, 0), add, setQty, clear, setCoupon, setCep, setShippingId }),
    [state, ready, add, setQty, clear, setCoupon, setCep, setShippingId]);

  return (
    <Ctx.Provider value={value}>
      {children}
      <div aria-live="polite">
        {toast && (
          <div className="toast card">
            <strong>🎉 {toast} foi pro carrinho!</strong>
            <div>
              <Link className="btn btn-sm btn-white" href="/carrinho" onClick={() => setToast('')}>Ver carrinho</Link>
              <button className="linkbtn" onClick={() => setToast('')}>continuar</button>
            </div>
          </div>
        )}
      </div>
    </Ctx.Provider>
  );
}

export function CartButton() {
  const { count } = useCart();
  return (
    <Link href="/carrinho" className="btn btn-red btn-sm iconbtn" aria-label={`Carrinho com ${count} itens`}>
      🛒 <span className="txt">Carrinho</span>
      <span key={count} className="badge-count bump">{count}</span>
    </Link>
  );
}

export function AddButton({ variantId, name, price, disabled, className = 'btn btn-red', label = 'Comprar' }:
  { variantId: number | null; name: string; price: number; disabled?: boolean; className?: string; label?: string }) {
  const { add } = useCart();
  return (
    <button className={className} disabled={disabled || !variantId} onClick={() => variantId && add(variantId, 1, { name, price })}>
      {disabled ? 'Esgotado' : label}
    </button>
  );
}
