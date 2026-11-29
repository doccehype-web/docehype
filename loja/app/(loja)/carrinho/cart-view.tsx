'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { brl } from '@/lib/format';
import { useCart } from '@/components/cart';
import { maskCep } from '@/components/cep';
import { useQuote } from '@/components/use-quote';
import { ShippingChoice, Totals } from '@/components/summary';
import { responsive } from '@/lib/img';

export function CartView() {
  const cart = useCart();
  const { quote: q, loading, error } = useQuote();
  const [coupon, setCouponInput] = useState('');
  const [cepInput, setCepInput] = useState('');
  useEffect(() => { if (cart.ready) { setCouponInput(cart.coupon); setCepInput(cart.cep); } }, [cart.ready, cart.coupon, cart.cep]);

  if (!cart.ready || (!q && loading)) return <p className="wrap section">Carregando seu carrinho...</p>;
  if (!cart.lines.length)
    return (
      <div className="wrap section">
        <div className="empty card"><img src="/brand/logo.png" alt="" /><h2>Seu carrinho está com fome</h2><p style={{ margin: '10px 0 20px' }}>Bora encher de doce importado?</p><Link href="/produtos" className="btn btn-red">Ver os doces</Link></div>
      </div>
    );
  if (!q) return <p className="wrap section alert alert-err">{error}</p>;
  const missing = cart.lines.filter((l) => !q.lines.some((x) => x.variantId === l.variantId));

  return (
    <div className="wrap cart-layout">
      <section className="card pad">
        {error && <p className="alert alert-err">{error}</p>}
        {q.warnings.map((w) => <p className="alert" key={w}>{w}</p>)}
        {missing.length > 0 && <button className="btn btn-sm" onClick={() => missing.forEach((l) => cart.setQty(l.variantId, 0))}>Remover itens indisponíveis</button>}
        {q.lines.map((l) => (
          <div className="cart-item" key={l.variantId}>
            <img {...responsive(l.image, '96px', [160, 240])} alt="" loading="lazy" />
            <div>
              {l.boxTokens.length ? <Link href="/hype-box"><strong>{l.name}</strong></Link> : <Link href={`/produtos/${l.slug}`}><strong>{l.name}</strong></Link>}
              <div className="muted">{brl(l.price)} cada{l.boxTokens.length > 0 && ' · questionário respondido ✓'}</div>
              <button className="linkbtn" onClick={() => cart.setQty(l.variantId, 0)}>remover</button>
            </div>
            {l.boxTokens.length > 0
              ? <div className="muted" style={{ textAlign: 'center', fontSize: '.85rem' }}>{l.qty} {l.qty > 1 ? 'boxes' : 'box'}<br /><Link href="/hype-box">+ outra box</Link></div>
              : (
                <div className="qty">
                  <button onClick={() => cart.setQty(l.variantId, l.qty - 1)} aria-label={`Diminuir ${l.name}`}>−</button>
                  <output>{l.qty}</output>
                  <button disabled={l.qty >= l.stock} onClick={() => cart.setQty(l.variantId, l.qty + 1)} aria-label={`Aumentar ${l.name}`}>+</button>
                </div>
              )}
            <strong>{brl(l.total)}</strong>
          </div>
        ))}
        <p style={{ marginTop: 16 }}><Link href="/produtos">← Continuar comprando</Link></p>
      </section>

      <aside className="card pad summary">
        <h2 style={{ marginBottom: 12 }}>Resumo</h2>
        {q.pixValue > 0 ? <p className="alert alert-ok">🎉 No Pix você economiza {brl(q.pixValue)}!</p> : (
          <div style={{ marginBottom: 14 }}>
            <small><strong>Faltam {brl(q.pixMissing)}</strong> para liberar o desconto no Pix</small>
            <div className="progress"><div style={{ width: `${Math.min(100, ((q.subtotal - q.discount) / (q.subtotal - q.discount + q.pixMissing || 1)) * 100)}%` }} /></div>
          </div>
        )}
        <form className="field" onSubmit={(e) => { e.preventDefault(); cart.setCoupon(coupon.trim().toUpperCase()); }}>
          <label htmlFor="cupom">Cupom</label>
          <div style={{ display: 'flex', gap: 8 }}><input id="cupom" value={coupon} onChange={(e) => setCouponInput(e.target.value)} /><button className="btn btn-sm btn-cream">Aplicar</button></div>
          {q.couponError && <small style={{ color: 'var(--cherry)', fontWeight: 800 }}>{q.couponError}</small>}
          {q.couponCode && <small className="price-pix">Cupom aplicado! <button type="button" className="linkbtn" onClick={() => { cart.setCoupon(''); setCouponInput(''); }}>remover</button></small>}
        </form>
        <form className="field" onSubmit={(e) => { e.preventDefault(); cart.setCep(cepInput); }}>
          <label htmlFor="cep">CEP</label>
          <div style={{ display: 'flex', gap: 8 }}><input id="cep" inputMode="numeric" placeholder="00000-000" value={cepInput} onChange={(e) => { const v = maskCep(e.target.value); setCepInput(v); if (v.length === 9) cart.setCep(v); }} /><button className="btn btn-sm btn-cream">OK</button></div>
          {cart.cep.length === 9 && !loading && !q.shippingOptions.length && <small style={{ color: 'var(--cherry)' }}>CEP sem opção de envio.</small>}
        </form>
        <ShippingChoice q={q} selected={q.shippingId} onSelect={cart.setShippingId} />
        <Totals q={q} />
        {q.lines.length > 0
          ? <Link href="/checkout" className="btn btn-red btn-block" style={{ marginTop: 14, fontSize: '1.25rem' }}>Finalizar compra 🔒</Link>
          : <button className="btn btn-block" disabled style={{ marginTop: 14 }}>Carrinho indisponível</button>}
      </aside>
    </div>
  );
}
