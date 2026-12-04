import { brl } from '@/lib/format';
import type { Quote } from '@/lib/pricing';

export function Totals({ q }: { q: Quote }) {
  return (
    <>
      <div className="sumrow"><span>Subtotal</span><span>{brl(q.subtotal)}</span></div>
      {q.discount > 0 && <div className="sumrow green"><span>Cupom {q.couponCode}</span><span>− {brl(q.discount)}</span></div>}
      <div className="sumrow"><span>Frete{q.shippingMethod ? ` (${q.shippingMethod})` : ''}</span><span>{q.shippingId ? (q.shipping ? brl(q.shipping) : 'Grátis') : 'informe o CEP'}</span></div>
      {q.pixDiscount > 0 && <div className="sumrow green"><span>Desconto Pix</span><span>− {brl(q.pixDiscount)}</span></div>}
      <div className="sumrow total"><span>Total</span><span>{brl(q.total)}</span></div>
    </>
  );
}

export function ShippingChoice({ q, selected, onSelect }: { q: Quote; selected: number | null; onSelect: (id: number) => void }) {
  return (
    <div role="radiogroup" aria-label="Forma de envio">
      {q.shippingOptions.map((o) => (
        <label key={o.id} className="option">
          <input type="radio" name="frete" checked={selected === o.id} onChange={() => onSelect(o.id)} />
          <span>{o.name}<small>{o.pickup ? o.note || 'Retire na loja. Avisamos quando o pedido estiver pronto.' : o.local ? o.note || 'Entrega local.' : `até ${o.days} dias úteis após a postagem`}</small></span>
          <span className="right">{o.price ? brl(o.price) : 'Grátis'}</span>
        </label>
      ))}
    </div>
  );
}
