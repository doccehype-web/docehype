import Link from 'next/link';
import type { Card } from '@/lib/catalog';
import type { Settings } from '@/lib/settings';
import { brl } from '@/lib/format';
import { bestInterestFree } from '@/lib/installments';
import { AddButton } from './cart';
import { NotifyButton } from './notify-button';
import { Flag } from './flag';
import { absolute } from '@/lib/seo';
import { PcardImages } from './pcard-images';
import { Stars } from './stars';
import { HScroll } from './hscroll';

export function ProductCard({ p, s }: { p: Card; s: Settings }) {
  const out = p.stock <= 0;
  const inst = bestInterestFree(p.price, s);
  const href = `/produtos/${p.slug}`;
  return (
    <article className={`pcard card${out ? ' is-out' : ''}`}>
      {out ? <span className="tag tag-out">Esgotado</span> : p.viral ? <span className="tag tag-viral">🔥 Viral</span> : p.stock <= 2 ? <span className="tag">Últimas!</span> : null}
      <PcardImages href={href} image={p.image} image2={p.image2} />
      <div className="pcard-body">
        <div className="pcard-brand">{p.country && <Flag code={p.country} height={14} />}{p.country && p.brand ? ' ' : ''}{p.brand}</div>
        <h3><Link href={href}>{p.name}</Link></h3>
        {p.ratingCount > 0 && <div className="pcard-rating"><Stars value={p.rating} size=".95rem" /> <small>({p.ratingCount})</small></div>}
        <div className="price">{brl(p.price)}</div>
        {/* No Pix o desconto vale para o carrinho acima do mínimo, então a oferta é descrita com a condição. */}
        <div className="price-pix">
          {p.price >= Number(s.pixMin) ? `${brl(Math.round(p.price * (1 - Number(s.pixPercent) / 100)))} no Pix` : `${s.pixPercent}% off no Pix acima de ${brl(Number(s.pixMin)).replace(',00', '')}`}
        </div>
        <div className="price-inst">{inst && inst.n > 1 ? `${inst.n}x de ${brl(inst.value)} sem juros` : ' '}</div>
        {p.variants > 1 && !out
          ? <Link href={href} className="btn btn-red btn-block">Escolher</Link>
          : <AddButton variantId={p.variantId} name={p.name} price={p.price} disabled={out} className="btn btn-red btn-block" />}
        {out && <NotifyButton phone={s.whatsapp} name={p.name} url={absolute(href)} />}
      </div>
    </article>
  );
}

export function ProductGrid({ items, s, cols }: { items: Card[]; s: Settings; cols?: 3 }) {
  return <div className={`products${cols ? ' cols-3' : ''}`}>{items.map((p) => <ProductCard key={p.id} p={p} s={s} />)}</div>;
}
export function ProductScroller({ items, s }: { items: Card[]; s: Settings }) {
  return <HScroll className="scroller" label="Produtos">{items.map((p) => <ProductCard key={p.id} p={p} s={s} />)}</HScroll>;
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="empty card">
      <img src="/brand/logo.png" alt="" />
      <h2>{title}</h2>
      <div style={{ marginTop: 10 }}>{children}</div>
    </div>
  );
}
