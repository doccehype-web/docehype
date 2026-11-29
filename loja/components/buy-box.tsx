'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { brl } from '@/lib/format';
import { bestInterestFree, installmentOptions, type InstallmentRules } from '@/lib/installments';
import { useCart } from './cart';
import { NotifyButton } from './notify-button';
import { responsive } from '@/lib/img';

type V = { id: number; name: string; price: number; compareAt: number | null; stock: number };
type Rules = InstallmentRules & { pixPercent: string; pixMin: string; whatsapp: string };

export function Gallery({ images, name }: { images: { url: string; alt: string }[]; name: string }) {
  const [i, setI] = useState(0);
  const [zoom, setZoom] = useState(false);
  const list = images.length ? images : [{ url: '/brand/logo.png', alt: name }];
  return (
    <div>
      <div className="gallery-main card">
        <img {...responsive(list[i].url, '(max-width: 1000px) 100vw, 800px')} alt={list[i].alt || name} className={zoom ? 'zoom' : ''} onClick={() => setZoom(!zoom)}
          onMouseMove={(e) => { const r = e.currentTarget.parentElement!.getBoundingClientRect(); e.currentTarget.style.transformOrigin = `${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`; }}
          onMouseLeave={() => setZoom(false)} fetchPriority="high" />
      </div>
      {list.length > 1 && (
        <div className="thumbs">{list.map((im, k) => <button key={im.url} onClick={() => { setI(k); setZoom(false); }} aria-current={k === i} aria-label={`Foto ${k + 1}`}><img {...responsive(im.url, '84px', [160, 240])} alt="" loading="lazy" /></button>)}</div>
      )}
    </div>
  );
}

export function BuyBox({ productName, productUrl, variants, rules }: { productName: string; productUrl: string; variants: V[]; rules: Rules }) {
  const [id, setId] = useState((variants.find((v) => v.stock > 0) ?? variants[0])?.id);
  const [qty, setQty] = useState(1);
  const { add } = useCart();
  const router = useRouter();
  const v = variants.find((x) => x.id === id);
  if (!v) return <p className="alert">Produto indisponível no momento.</p>;
  const out = v.stock <= 0;
  const free = bestInterestFree(v.price, rules);
  const all = installmentOptions(v.price, rules);
  const pixMin = Number(rules.pixMin);
  const doAdd = () => add(v.id, qty, { name: productName, price: v.price });
  return (
    <div className="buybox">
      {variants.length > 1 && (
        <div className="variant-pick" role="group" aria-label="Variações">
          {variants.map((x) => <button key={x.id} className="btn btn-sm btn-white" aria-pressed={x.id === id} onClick={() => { setId(x.id); setQty(1); }}>{x.name}{x.stock <= 0 ? ' (esgotado)' : ''}</button>)}
        </div>
      )}
      <div style={{ marginTop: 14 }}>
        {v.compareAt && v.compareAt > v.price && <s className="muted">{brl(v.compareAt)}</s>}
        <div className="price">{brl(v.price)}</div>
        {free && free.n > 1 && <p>ou <strong>{free.n}x de {brl(free.value)}</strong> sem juros{all.length > free.n ? ` (até ${rules.installmentsMax}x no cartão)` : ''}</p>}
        <p className="price-pix" style={{ fontSize: '1rem' }}>💸 {rules.pixPercent}% off no Pix em compras acima de {brl(pixMin)}{v.price * qty >= pixMin ? `: ${brl(Math.round(v.price * qty * (1 - Number(rules.pixPercent) / 100)))}` : ''}</p>
      </div>
      <p style={{ marginTop: 10, fontWeight: 800 }}>{out ? '😢 Esgotado' : v.stock <= 3 ? `⚡ Corre! Só ${v.stock} em estoque` : '✅ Em estoque, pronto pra envio'}</p>
      {out ? (
        <>
          <div className="buyrow"><button className="btn btn-red btn-block" disabled>Esgotado</button></div>
          <NotifyButton phone={rules.whatsapp} name={v.name === 'Único' ? productName : `${productName} - ${v.name}`} url={productUrl} />
        </>
      ) : (
        <>
          <div className="buyrow">
            <div className="qty">
              <button onClick={() => setQty(Math.max(1, qty - 1))} aria-label="Diminuir quantidade">−</button>
              <output aria-label="Quantidade">{qty}</output>
              <button onClick={() => setQty(Math.min(v.stock, qty + 1))} aria-label="Aumentar quantidade">+</button>
            </div>
            <button className="btn btn-red" style={{ flex: 1, fontSize: '1.3rem', minWidth: 220 }} onClick={() => { doAdd(); router.push('/carrinho'); }}>Comprar agora</button>
          </div>
          <button className="btn btn-cream btn-block" onClick={doAdd}>🛒 Adicionar ao carrinho</button>
        </>
      )}
    </div>
  );
}
