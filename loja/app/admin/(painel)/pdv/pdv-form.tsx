'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CircleCheck, Minus, Plus, Search, Trash2, TriangleAlert, UserRound, X } from 'lucide-react';
import { quotePdv, searchCustomers, submitPdv } from '@/app/actions/pdv';
import { brl, centsInput, PAYMENT_METHOD, PDV_CHANNELS, PDV_METHODS, toCents } from '@/lib/format';
import { pdvTotals } from '@/lib/pdv-math';
import { maskCpf, maskPhone } from '@/lib/mask';

type Product = { id: number; name: string; brand: string; sku: string; gtin: string; price: number; stock: number; image: string };
type Line = { id: number; qty: number; price: string };
type Found = Awaited<ReturnType<typeof searchCustomers>>[number];
type Option = { id: number; name: string; price: number; days: number };

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const NO_ADDRESS = { cep: '', street: '', number: '', complement: '', district: '', city: '', state: '' };
const NO_CUSTOMER = { id: null as number | null, name: '', phone: '', email: '', cpf: '' };
const newKey = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

export function PdvForm({ catalog, rules }: { catalog: Product[]; rules: { pixPercent: number; pixMin: number; installmentsMax: number } }) {
  const router = useRouter();
  const byId = useMemo(() => new Map(catalog.map((p) => [p.id, p])), [catalog]);
  const [term, setTerm] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [channel, setChannel] = useState('whatsapp');
  const [customer, setCustomer] = useState(NO_CUSTOMER);
  const [find, setFind] = useState('');
  const [found, setFound] = useState<Found[]>([]);
  const [focus, setFocus] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [delivery, setDelivery] = useState<'retirada' | 'envio'>('retirada');
  const [address, setAddress] = useState(NO_ADDRESS);
  const [mode, setMode] = useState<'tabela' | 'manual'>('tabela');
  const [options, setOptions] = useState<Option[]>([]);
  const [rateId, setRateId] = useState<number | null>(null);
  const [manual, setManual] = useState({ name: 'Motoboy', price: '', days: '1' });
  const [discountType, setDiscountType] = useState<'valor' | 'percentual'>('valor');
  const [discountValue, setDiscountValue] = useState('');
  const [discountReason, setDiscountReason] = useState('');
  const [applyPix, setApplyPix] = useState(true);
  const [method, setMethod] = useState('pix');
  const [installments, setInstallments] = useState(1);
  const [received, setReceived] = useState(true);
  const [reference, setReference] = useState('');
  const [fee, setFee] = useState('');
  const [delivered, setDelivered] = useState(false);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const key = useRef('');
  const searchRef = useRef<HTMLInputElement>(null);

  const results = useMemo(() => {
    const t = norm(term.trim());
    if (!t) return [];
    return catalog.filter((p) => norm(`${p.name} ${p.brand} ${p.sku} ${p.gtin}`).includes(t)).sort((a, b) => Number(b.stock > 0) - Number(a.stock > 0)).slice(0, 8);
  }, [term, catalog]);

  const priceOf = (l: Line) => toCents(l.price);
  const subtotal = lines.reduce((s, l) => s + priceOf(l) * l.qty, 0);
  const discount = discountType === 'percentual' ? Math.round((subtotal * Math.min(100, Number(discountValue.replace(',', '.')) || 0)) / 100) : toCents(discountValue);
  const selected = options.find((o) => o.id === rateId);
  const shipping = delivery === 'retirada' ? 0 : mode === 'manual' ? toCents(manual.price) : selected?.price ?? 0;
  const t = pdvTotals({ subtotal, discount, shipping, applyPix, method, pixPercent: rules.pixPercent, pixMin: rules.pixMin });
  const items = lines.map((l) => ({ variantId: l.id, qty: l.qty, price: priceOf(l) }));
  const itemsKey = JSON.stringify(items);

  function add(p: Product) {
    if (p.stock <= 0) return;
    setLines((cur) => cur.some((l) => l.id === p.id)
      ? cur.map((l) => (l.id === p.id ? { ...l, qty: Math.min(p.stock, l.qty + 1) } : l))
      : [...cur, { id: p.id, qty: 1, price: centsInput(p.price) }]);
    setTerm('');
    searchRef.current?.focus();
  }
  const patch = (id: number, data: Partial<Line>) => setLines((cur) => cur.map((l) => (l.id === id ? { ...l, ...data } : l)));

  // Clientes da base: com o campo vazio e em foco mostra os recentes; com 2+ letras busca por nome, telefone, e-mail ou CPF.
  useEffect(() => {
    const q = find.trim();
    if (customer.id || q.length === 1 || (!q && !focus)) { setFound([]); setSearched(false); return; }
    let alive = true;
    setSearching(true);
    const timer = setTimeout(() => {
      searchCustomers(q).then((r) => { if (alive) { setFound(r); setSearched(true); } }).catch(() => { if (alive) { setFound([]); setSearched(true); } }).finally(() => { if (alive) setSearching(false); });
    }, q ? 250 : 0);
    return () => { alive = false; clearTimeout(timer); };
  }, [find, focus, customer.id]);

  // Frete pela tabela: recalcula quando muda o CEP ou os itens.
  useEffect(() => {
    const cep = address.cep.replace(/\D/g, '');
    if (delivery !== 'envio' || mode !== 'tabela' || cep.length !== 8 || !lines.length) { setOptions([]); return; }
    let alive = true;
    const timer = setTimeout(() => {
      quotePdv(cep, items).then((r) => {
        if (!alive) return;
        setOptions(r.options);
        setRateId((id) => (r.options.some((o) => o.id === id) ? id : r.options[0]?.id ?? null));
      }).catch(() => alive && setOptions([]));
    }, 350);
    return () => { alive = false; clearTimeout(timer); };
  }, [address.cep, delivery, mode, itemsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  async function lookupCep(value: string) {
    const digits = value.replace(/\D/g, '').slice(0, 8);
    setAddress((a) => ({ ...a, cep: digits.replace(/^(\d{5})(\d)/, '$1-$2') }));
    if (digits.length !== 8) return;
    try {
      const d = await (await fetch(`https://viacep.com.br/ws/${digits}/json/`)).json();
      if (!d.erro) setAddress((a) => ({ ...a, street: d.logradouro || a.street, district: d.bairro || a.district, city: d.localidade || a.city, state: d.uf || a.state }));
    } catch { /* o vendedor digita o endereço */ }
  }

  function pick(c: Found) {
    setCustomer({ id: c.id, name: c.name, phone: maskPhone(c.phone), email: c.email, cpf: maskCpf(c.cpf) });
    if (c.address) setAddress({ ...c.address, cep: c.address.cep.replace(/^(\d{5})(\d)/, '$1-$2') });
    setFind(''); setFound([]); setSearched(false);
  }

  function reset() {
    setLines([]); setCustomer(NO_CUSTOMER); setAddress(NO_ADDRESS); setDelivery('retirada'); setDiscountValue(''); setDiscountReason('');
    setReference(''); setFee(''); setNotes(''); setDelivered(false); setReceived(true); setMethod('pix'); setInstallments(1); setError(''); key.current = '';
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!lines.length) { setError('Adicione pelo menos um produto.'); return; }
    setSending(true);
    key.current ||= newKey();
    try {
      const r = await submitPdv({
        requestKey: key.current, channel, items, customer, delivery, address,
        shipping: { mode, rateId, price: toCents(manual.price), name: manual.name, days: Number(manual.days) || 0 },
        discount: t.discount, discountReason, applyPix,
        payment: { method, installments, received, reference, fee: toCents(fee) },
        delivered: delivered && received, notes,
      });
      if (r.id) { router.push(`/admin/pedidos/${r.id}?ok=${encodeURIComponent('Venda registrada. Estoque atualizado.')}`); return; }
      setError(r.error ?? 'Não foi possível registrar.');
    } catch { setError('Falha de conexão. Clique de novo: a venda não será duplicada.'); }
    setSending(false);
  }

  // Enter nos campos não deve fechar a venda sem querer.
  const noEnter = (e: React.KeyboardEvent<HTMLFormElement>) => { if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') e.preventDefault(); };
  const addressField = (k: keyof typeof NO_ADDRESS, label: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="field"><label htmlFor={`pdv-${k}`}>{label}</label><input id={`pdv-${k}`} value={address[k]} onChange={(e) => setAddress({ ...address, [k]: k === 'state' ? e.target.value.toUpperCase() : e.target.value })} {...extra} /></div>
  );

  return (
    <form className="pdv" onSubmit={submit} onKeyDown={noEnter}>
      <div className="pdv-col">
        <section className="card pad">
          <h2>1. Produtos</h2>
          <div className="pdv-search">
            <Search className="ic" aria-hidden />
            <input ref={searchRef} value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Nome, marca, SKU ou código de barras" aria-label="Buscar produto" autoComplete="off"
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                // leitor de código de barras envia Enter: adiciona o código exato ou o primeiro resultado
                const hit = catalog.find((p) => term.trim() && (p.gtin === term.trim() || p.sku === term.trim())) ?? results.find((p) => p.stock > 0);
                if (hit) add(hit);
              }} />
          </div>
          {term && (
            <ul className="pdv-results">
              {results.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => add(p)} disabled={p.stock <= 0}>
                    {p.image ? <img className="thumb" src={p.image} alt="" /> : <span className="thumb" />}
                    <span><strong>{p.name}</strong><small>{p.stock > 0 ? `${p.stock} em estoque` : 'sem estoque'}</small></span>
                    <b>{brl(p.price)}</b>
                  </button>
                </li>
              ))}
              {!results.length && <li className="muted" style={{ padding: 10 }}>Nenhum produto encontrado.</li>}
            </ul>
          )}
          {!lines.length && !term && <p className="muted">Busque um produto para começar a venda.</p>}
          {lines.map((l) => {
            const p = byId.get(l.id)!;
            return (
              <div className="pdv-line" key={l.id}>
                {p.image ? <img className="thumb" src={p.image} alt="" /> : <span className="thumb" />}
                <div className="pdv-name"><strong>{p.name}</strong><small className="muted">tabela {brl(p.price)} · estoque {p.stock}{priceOf(l) !== p.price ? ' · preço alterado' : ''}</small></div>
                <div className="pdv-qty">
                  <button type="button" onClick={() => patch(l.id, { qty: Math.max(1, l.qty - 1) })} aria-label={`Diminuir ${p.name}`}><Minus className="ic" aria-hidden /></button>
                  <input type="number" min={1} max={p.stock} value={l.qty} aria-label={`Quantidade de ${p.name}`} onChange={(e) => patch(l.id, { qty: Math.max(1, Math.min(p.stock, Math.floor(Number(e.target.value)) || 1)) })} />
                  <button type="button" onClick={() => patch(l.id, { qty: Math.min(p.stock, l.qty + 1) })} aria-label={`Aumentar ${p.name}`}><Plus className="ic" aria-hidden /></button>
                </div>
                <label className="pdv-price"><span>Preço un.</span><input inputMode="decimal" value={l.price} aria-label={`Preço de ${p.name}`} onChange={(e) => patch(l.id, { price: e.target.value })} /></label>
                <b className="pdv-total">{brl(priceOf(l) * l.qty)}</b>
                <button type="button" className="pdv-remove" onClick={() => setLines((c) => c.filter((x) => x.id !== l.id))} aria-label={`Remover ${p.name}`}><Trash2 className="ic" aria-hidden /></button>
              </div>
            );
          })}
        </section>

        <section className="card pad">
          <h2>2. Cliente</h2>
          <div className="field">
            <label htmlFor="pdv-find">Buscar cliente já cadastrado</label>
            <input id="pdv-find" value={find} onChange={(e) => setFind(e.target.value)} onFocus={() => setFocus(true)} placeholder="Toque aqui para ver os recentes, ou digite nome, telefone, e-mail ou CPF" autoComplete="off" />
          </div>
          {!customer.id && (focus || find) && (
            <div className="pdv-found" aria-live="polite">
              {searching && !found.length && <p className="muted">Buscando clientes…</p>}
              {found.length > 0 && <p className="pdv-found-title">{find.trim() ? `${found.length} ${found.length === 1 ? 'cliente encontrado' : 'clientes encontrados'}` : 'Clientes recentes (escolha um, ou preencha abaixo para cadastrar um novo)'}</p>}
              {found.length > 0 && (
                <ul className="pdv-results">
                  {found.map((c) => <li key={c.id}><button type="button" onClick={() => pick(c)}><UserRound className="ic" aria-hidden /><span><strong>{c.name}</strong><small>{[c.phone, c.email, c.city].filter(Boolean).join(' · ') || 'sem contato'}</small></span></button></li>)}
                </ul>
              )}
              {searched && !searching && !found.length && <p className="muted">{find.trim() ? 'Nenhum cliente encontrado com esse dado. Preencha os campos abaixo para cadastrar um novo.' : 'Ainda não há clientes cadastrados. Preencha os campos abaixo.'}</p>}
              {find.trim().length === 1 && <p className="muted">Digite pelo menos 2 letras para buscar.</p>}
            </div>
          )}
          {customer.id && <p className="alert alert-ok"><CircleCheck className="ic" aria-hidden /> Cliente cadastrado selecionado. <button type="button" className="linkbtn" onClick={() => { setCustomer(NO_CUSTOMER); setAddress(NO_ADDRESS); }}><X className="ic" aria-hidden /> trocar</button></p>}
          <div className="grid-2">
            <div className="field"><label htmlFor="pdv-name">Nome *</label><input id="pdv-name" required value={customer.name} readOnly={!!customer.id} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} /></div>
            <div className="field"><label htmlFor="pdv-phone">WhatsApp com DDD</label><input id="pdv-phone" inputMode="tel" placeholder="(19) 99999-9999" value={customer.phone} onChange={(e) => setCustomer({ ...customer, phone: maskPhone(e.target.value) })} /></div>
            <div className="field"><label htmlFor="pdv-cpf">CPF (necessário para NF-e)</label><input id="pdv-cpf" inputMode="numeric" placeholder="000.000.000-00" value={customer.cpf} onChange={(e) => setCustomer({ ...customer, cpf: maskCpf(e.target.value) })} /></div>
            <div className="field"><label htmlFor="pdv-email">E-mail (opcional)</label><input id="pdv-email" type="email" value={customer.email} onChange={(e) => setCustomer({ ...customer, email: e.target.value })} /></div>
          </div>
        </section>

        <section className="card pad">
          <h2>3. Entrega</h2>
          <div className="pdv-choices" role="radiogroup" aria-label="Tipo de entrega">
            {([['retirada', 'Retirada / em mãos'], ['envio', 'Enviar para o cliente']] as const).map(([v, label]) => <button type="button" key={v} role="radio" aria-checked={delivery === v} onClick={() => setDelivery(v)}>{label}</button>)}
          </div>
          {delivery === 'envio' && (<>
            <div className="grid-3">
              <div className="field"><label htmlFor="pdv-cep">CEP</label><input id="pdv-cep" inputMode="numeric" value={address.cep} onChange={(e) => lookupCep(e.target.value)} /></div>
              {addressField('city', 'Cidade')}
              {addressField('state', 'UF', { maxLength: 2 })}
            </div>
            {addressField('street', 'Rua')}
            <div className="grid-3">{addressField('number', 'Número')}{addressField('complement', 'Complemento')}{addressField('district', 'Bairro')}</div>
            <div className="pdv-choices" role="radiogroup" aria-label="Como calcular o frete">
              {([['tabela', 'Frete pela tabela'], ['manual', 'Frete combinado (manual)']] as const).map(([v, label]) => <button type="button" key={v} role="radio" aria-checked={mode === v} onClick={() => setMode(v)}>{label}</button>)}
            </div>
            {mode === 'tabela' ? (
              options.length ? options.map((o) => <label key={o.id} className="option"><input type="radio" name="pdv-frete" checked={rateId === o.id} onChange={() => setRateId(o.id)} /><span>{o.name}<small>até {o.days} dias úteis</small></span><span className="right">{o.price ? brl(o.price) : 'Grátis'}</span></label>)
                : <p className="muted">Informe o CEP (com produtos na venda) para ver as opções.</p>
            ) : (
              <div className="grid-3">
                <div className="field"><label htmlFor="pdv-mname">Forma de envio</label><input id="pdv-mname" value={manual.name} onChange={(e) => setManual({ ...manual, name: e.target.value })} /></div>
                <div className="field"><label htmlFor="pdv-mprice">Valor (R$)</label><input id="pdv-mprice" inputMode="decimal" placeholder="0,00" value={manual.price} onChange={(e) => setManual({ ...manual, price: e.target.value })} /></div>
                <div className="field"><label htmlFor="pdv-mdays">Prazo (dias)</label><input id="pdv-mdays" inputMode="numeric" value={manual.days} onChange={(e) => setManual({ ...manual, days: e.target.value })} /></div>
              </div>
            )}
          </>)}
        </section>
      </div>

      <aside className="card pad pdv-summary">
        <h2>4. Pagamento</h2>
        <div className="field"><label htmlFor="pdv-channel">Venda feita por</label><select id="pdv-channel" value={channel} onChange={(e) => setChannel(e.target.value)}>{Object.entries(PDV_CHANNELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <div className="field"><label htmlFor="pdv-method">Forma de pagamento</label><select id="pdv-method" value={method} onChange={(e) => setMethod(e.target.value)}>{PDV_METHODS.map((m) => <option key={m} value={m}>{PAYMENT_METHOD[m]}</option>)}</select></div>
        {(method === 'cartao' || method === 'link') && <div className="field"><label htmlFor="pdv-inst">Parcelas</label><select id="pdv-inst" value={installments} onChange={(e) => setInstallments(Number(e.target.value))}>{Array.from({ length: rules.installmentsMax }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}x</option>)}</select></div>}
        <div className="field">
          <label htmlFor="pdv-discount">Desconto</label>
          <div className="row">
            <select aria-label="Tipo de desconto" value={discountType} onChange={(e) => setDiscountType(e.target.value as 'valor' | 'percentual')} style={{ maxWidth: 90 }}><option value="valor">R$</option><option value="percentual">%</option></select>
            <input id="pdv-discount" inputMode="decimal" placeholder="0" value={discountValue} onChange={(e) => setDiscountValue(e.target.value)} />
          </div>
        </div>
        {t.discount > 0 && <div className="field"><label htmlFor="pdv-reason">Motivo do desconto</label><input id="pdv-reason" value={discountReason} onChange={(e) => setDiscountReason(e.target.value)} placeholder="Fica no histórico do pedido" /></div>}
        {method === 'pix' && <label className="check" style={{ marginBottom: 12 }}><input type="checkbox" checked={applyPix} onChange={(e) => setApplyPix(e.target.checked)} /> Aplicar {rules.pixPercent}% do Pix (a partir de {brl(rules.pixMin)})</label>}

        <div className="pdv-sums" aria-live="polite">
          <div className="sumrow"><span>Subtotal</span><span>{brl(t.subtotal)}</span></div>
          {t.discount > 0 && <div className="sumrow green"><span>Desconto</span><span>− {brl(t.discount)}</span></div>}
          {t.pixDiscount > 0 && <div className="sumrow green"><span>Desconto Pix</span><span>− {brl(t.pixDiscount)}</span></div>}
          <div className="sumrow"><span>Frete</span><span>{brl(t.shipping)}</span></div>
          <div className="sumrow total"><span>Total</span><span>{brl(t.total)}</span></div>
        </div>

        <label className="check" style={{ margin: '12px 0 8px' }}><input type="checkbox" checked={received} onChange={(e) => setReceived(e.target.checked)} /> <strong>Pagamento já recebido</strong></label>
        {received ? (<>
          <div className="field"><label htmlFor="pdv-ref">Comprovante / referência</label><input id="pdv-ref" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Ex.: final do ID do Pix, NSU" /></div>
          <div className="field"><label htmlFor="pdv-fee">Taxa da maquininha ou link (R$)</label><input id="pdv-fee" inputMode="decimal" placeholder="0,00" value={fee} onChange={(e) => setFee(e.target.value)} /></div>
          <label className="check" style={{ marginBottom: 12 }}><input type="checkbox" checked={delivered} onChange={(e) => setDelivered(e.target.checked)} /> Já entreguei os produtos</label>
        </>) : <p className="muted" style={{ marginBottom: 12 }}>O pedido fica “aguardando pagamento” e o estoque já é reservado.</p>}
        <div className="field"><label htmlFor="pdv-notes">Observações internas</label><textarea id="pdv-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></div>

        {received && !customer.cpf && <p className="alert"><TriangleAlert className="ic" aria-hidden /> Sem CPF, a nota fiscal pode precisar dele depois.</p>}
        <div aria-live="assertive">{error && <p className="alert alert-err"><TriangleAlert className="ic" aria-hidden /> {error}</p>}</div>
        <button className="btn btn-lime btn-block pdv-submit" disabled={sending || !lines.length}>{sending ? 'Registrando...' : `Registrar venda · ${brl(t.total)}`}</button>
        <button type="button" className="btn btn-white btn-sm btn-block" style={{ marginTop: 8 }} onClick={() => { if (!lines.length || window.confirm('Limpar a venda atual?')) reset(); }}>Limpar</button>
      </aside>
    </form>
  );
}
