'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { brl } from '@/lib/format';
import { cartToken, saveCart, useCart } from '@/components/cart';
import { maskCep } from '@/components/cep';
import { useQuote } from '@/components/use-quote';
import { ShippingChoice, Totals } from '@/components/summary';
import { track } from '@/components/tracking';
import { maskCpf, maskPhone } from '@/lib/mask';

export type Prefill = Partial<Record<'name' | 'email' | 'phone' | 'cpf' | 'cep' | 'street' | 'number' | 'complement' | 'district' | 'city' | 'state', string>>;


export function CheckoutForm({ prefill, logged }: { prefill: Prefill; logged: boolean }) {
  const cart = useCart();
  const router = useRouter();
  const [method, setMethod] = useState('pix');
  const [installments, setInstallments] = useState(1);
  const [f, setF] = useState<Record<string, string>>(() => {
    const base = { name: '', email: '', phone: '', cpf: '', cep: '', street: '', number: '', complement: '', district: '', city: '', state: '', ...prefill };
    return { ...base, phone: maskPhone(base.phone), cpf: maskCpf(base.cpf) }; // o cadastro guarda só números: formata para exibir
  });
  const [consent, setConsent] = useState(false);
  const [news, setNews] = useState(false);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const { quote: q, loading, refresh } = useQuote(method);
  // Retirada no local: o cliente não recebe nada em casa, então não pedimos rua, número etc. (só o CEP, que define a opção).
  const pickup = !!q?.shippingOptions.find((o) => o.id === q.shippingId)?.pickup;
  const started = useRef(false);
  const lookedUp = useRef('');

  useEffect(() => { if (cart.ready) setF((v) => ({ ...v, cep: v.cep ? maskCep(v.cep) : cart.cep })); }, [cart.ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (f.cep.length !== 9) return;
    if (f.cep !== cart.cep) cart.setCep(f.cep);
    if (lookedUp.current === f.cep) return;
    lookedUp.current = f.cep;
    // Preenchimento automático via ViaCEP (envia somente o CEP). Se falhar, o cliente digita.
    fetch(`https://viacep.com.br/ws/${f.cep.replace('-', '')}/json/`).then((r) => r.json()).then((d) => {
      if (!d.erro) setF((v) => ({ ...v, street: d.logradouro || v.street, district: d.bairro || v.district, city: d.localidade || v.city, state: d.uf || v.state }));
    }).catch(() => {});
  }, [f.cep]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (q && q.lines.length && !started.current) { started.current = true; track('begin_checkout', { value: q.subtotal, items: q.lines.map((l) => ({ id: l.variantId, name: l.name, price: l.price, qty: l.qty })) }); }
  }, [q]);

  // Carrinhos abandonados: registra se a pessoa chegou ao checkout e se preencheu tudo até o pagamento.
  const reachedPayment = !!q?.shippingId && !!f.name && !!f.email && f.phone.length >= 14 && f.cpf.length === 14;
  useEffect(() => {
    if (!cart.ready || !cart.lines.length || done) return;
    const t = setTimeout(() => saveCart(cart.lines, { stage: reachedPayment ? 'pagamento' : 'checkout', ...(reachedPayment ? { email: f.email, name: f.name, phone: f.phone } : {}) }), 2000);
    return () => clearTimeout(t);
  }, [cart.ready, cart.lines, reachedPayment]); // eslint-disable-line react-hooks/exhaustive-deps

  if (done) return <p className="wrap section">Pedido criado! Redirecionando...</p>;
  if (cart.ready && !cart.lines.length) return <div className="wrap section"><div className="empty card"><h2>Carrinho vazio</h2><p><Link href="/produtos">Escolher doces</Link></p></div></div>;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(''); setSending(true);
    const { name, email, phone, cpf, ...address } = f;
    try {
      const r = await fetch('/api/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cartToken: cartToken(), items: cart.lines, coupon: q?.couponCode ? cart.coupon : '', shippingId: cart.shippingId, method, installments, consent, customer: { name, email, phone, cpf, acceptsNews: news }, address }) });
      const j = await r.json();
      if (!r.ok) { setError(j.error || 'Erro ao finalizar.'); setSending(false); refresh(); return; }
      setDone(true);
      cart.clear();
      if (j.pay) { window.location.assign(j.pay); return; } // vai pagar no Mercado Pago
      router.push(`/pedido/${j.code}?t=${j.token}`);
    } catch { setError('Falha de conexão. Tente novamente.'); setSending(false); }
  }

  const field = (key: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, mask?: (v: string) => string) => (
    <div className="field">
      <label htmlFor={`ck-${key}`}>{label}</label>
      <input id={`ck-${key}`} required value={f[key]} onChange={(e) => setF({ ...f, [key]: mask ? mask(e.target.value) : e.target.value })} {...props} />
    </div>
  );

  return (
    <form className="wrap cart-layout" onSubmit={submit}>
      <div>
        <section className="card pad step">
          <h2><b>1</b> Seus dados</h2>
          {!logged && <p style={{ marginBottom: 12 }}>Já tem conta? <Link href="/conta">Entrar</Link> (ou compre sem cadastro).</p>}
          <div className="grid-2">
            {field('name', 'Nome completo', { autoComplete: 'name' })}
            {field('email', 'E-mail', { type: 'email', autoComplete: 'email', readOnly: logged, onBlur: (e) => { if (e.target.validity.valid && e.target.value) saveCart(cart.lines, { email: e.target.value, name: f.name, phone: f.phone }); } })}
            {field('phone', 'WhatsApp com DDD', { type: 'tel', autoComplete: 'tel', inputMode: 'tel', placeholder: '(19) 99999-9999' }, maskPhone)}
            {field('cpf', 'CPF (para a nota fiscal)', { inputMode: 'numeric', placeholder: '000.000.000-00' }, maskCpf)}
          </div>
          <p className="muted" style={{ fontSize: '.8rem', marginTop: 6 }}>Se a compra não for concluída, podemos enviar um lembrete deste carrinho. Dá para cancelar no próprio e-mail.</p>
        </section>
        <section className="card pad step">
          <h2><b>2</b> {pickup ? 'Retirada' : 'Entrega'}</h2>
          <div className="grid-3">{field('cep', 'CEP', { inputMode: 'numeric', autoComplete: 'postal-code' }, maskCep)}</div>
          {pickup ? (
            <p className="alert alert-ok" role="status" style={{ margin: '10px 0' }}>Você escolheu <b>retirada no local</b>: não precisa informar endereço de entrega.</p>
          ) : (
            <>
              {field('street', 'Rua', { autoComplete: 'address-line1' })}
              <div className="grid-3">
                {field('number', 'Número')}
                {field('complement', 'Complemento', { required: false })}
                {field('district', 'Bairro')}
              </div>
              <div className="grid-2">{field('city', 'Cidade', { autoComplete: 'address-level2' })}{field('state', 'UF', { maxLength: 2 }, (v) => v.toUpperCase())}</div>
            </>
          )}
          {q && <ShippingChoice q={q} selected={q.shippingId} onSelect={cart.setShippingId} />}
        </section>
        <section className="card pad step">
          <h2><b>3</b> Pagamento</h2>
          {[['pix', '💸 Pix', q && q.pixValue > 0 ? `Economize ${brl(q.pixValue)}` : 'Aprovação rápida'], ['cartao', '💳 Mercado Pago', 'Cartão de crédito parcelado e outras formas do Mercado Pago']].map(([v, t, d]) => (
            <label key={v} className="option"><input type="radio" name="pagamento" checked={method === v} onChange={() => setMethod(v)} /><span>{t}<small>{d}</small></span></label>
          ))}
          {method === 'cartao' && q && (
            <div className="field">
              <label htmlFor="parcelas">Parcelas</label>
              <select id="parcelas" value={Math.min(installments, q.installments.length)} onChange={(e) => setInstallments(Number(e.target.value))}>
                {q.installments.map((o) => <option key={o.n} value={o.n}>{o.interestFree ? `${o.n}x de ${brl(o.value)} sem juros` : `${o.n}x com juros do Mercado Pago`}</option>)}
              </select>
            </div>
          )}
          <p className="muted" style={{ fontSize: '.86rem' }}>O pagamento é feito no ambiente seguro do Mercado Pago. A loja não recebe nem guarda dados do cartão.</p>
        </section>
      </div>
      <aside className="card pad summary">
        <h2 style={{ marginBottom: 10 }}>Seu pedido</h2>
        {q?.lines.map((l) => <div className="sumrow" key={l.variantId}><span>{l.qty}× {l.name}</span><span>{brl(l.total)}</span></div>)}
        <hr style={{ border: 'none', borderTop: '2px dashed #dcc393', margin: '10px 0' }} />
        {q && <Totals q={q} />}
        {q?.warnings.map((w) => <p className="alert" key={w}>{w}</p>)}
        <label className="check" style={{ marginTop: 14 }}><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} required /><span>Li e aceito os <Link href="/politicas/termos-de-uso" target="_blank">termos</Link> e a <Link href="/politicas/politica-de-privacidade" target="_blank">política de privacidade</Link>.</span></label>
        <label className="check" style={{ marginTop: 8 }}><input type="checkbox" checked={news} onChange={(e) => setNews(e.target.checked)} /><span>Quero receber novidades e ofertas.</span></label>
        <div aria-live="assertive">{error && <p className="alert alert-err">{error}</p>}</div>
        <button className="btn btn-red btn-block" style={{ marginTop: 14, fontSize: '1.3rem' }} disabled={sending || loading || !q?.shippingId}>{sending ? 'Enviando...' : 'Fechar pedido 🔒'}</button>
        {q && !q.shippingId && <p className="muted center" style={{ marginTop: 8, fontSize: '.85rem' }}>Informe o CEP para continuar.</p>}
      </aside>
    </form>
  );
}
