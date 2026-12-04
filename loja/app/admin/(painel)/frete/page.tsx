import { TriangleAlert } from 'lucide-react';
import type { ShippingRate } from '@prisma/client';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { brl, centsInput } from '@/lib/format';
import { deleteRate, savePickup, saveRate } from '@/app/actions/admin';
import { getSettings } from '@/lib/settings';
import { ConfirmButton } from '@/components/admin/nav';
import { Check, Input } from '@/components/admin/ui';

export const metadata = { title: 'Frete' };

function RateForm({ r }: { r?: ShippingRate }) {
  const form = `r${r?.id ?? 0}`;
  return (
    <form id={form} action={saveRate}>
      <input type="hidden" name="id" value={r?.id ?? 0} />
      <div className="grid-3">
        <Input form={form} name="name" label="Serviço" defaultValue={r?.name} placeholder="PAC" required />
        <Input form={form} name="states" label="Estados (UF) ou *" defaultValue={r?.states ?? '*'} required />
        <Input form={form} name="days" label="Prazo (dias úteis)" type="number" min={1} defaultValue={r?.days ?? 7} />
        <Input form={form} name="price" label="Preço até 1 kg (R$)" defaultValue={centsInput(r?.price)} required />
        <Input form={form} name="extraKg" label="Por kg adicional (R$)" defaultValue={centsInput(r?.extraKg)} />
        <Input form={form} name="freeAbove" label="Grátis acima de (R$)" defaultValue={centsInput(r?.freeAbove)} />
      </div>
      <Check name="active" label="Ativa" defaultChecked={r?.active ?? true} />
      <button className="btn btn-sm">Salvar tarifa</button>
    </form>
  );
}

export default async function Page() {
  await requireAdmin(true);
  const [rates, st] = await Promise.all([db.shippingRate.findMany({ orderBy: [{ states: 'asc' }, { price: 'asc' }] }), getSettings()]);
  const cep = (v: string) => (v.length === 8 ? `${v.slice(0, 5)}-${v.slice(5)}` : v);
  return (
    <>
      <h1>Frete</h1>
      <p className="alert"><TriangleAlert className="ic" aria-hidden /> A instalação traz <strong>valores de exemplo</strong>. Ajuste com os preços reais antes de vender. A cotação automática (Melhor Envio/Frenet) entra na fase de integrações. Uma tarifa do estado tem prioridade sobre a tarifa “*” de mesmo nome.</p>
      <form action={savePickup} className="card pad adm-block">
        <h2 style={{ marginBottom: 6 }}>Retirada no local (grátis)</h2>
        <p className="muted" style={{ marginBottom: 12 }}>Aparece no carrinho e no fechamento do pedido, <strong>sem custo</strong>, só para quem digitar um CEP dentro da faixa abaixo (padrão: Itapira-SP, 13970-000 a 13974-999). Os outros clientes continuam vendo só o frete normal.</p>
        <Check name="pickupOn" label="Oferecer retirada no local" defaultChecked={st.pickupOn === '1'} />
        <Input name="pickupName" label="Nome da opção" defaultValue={st.pickupName} maxLength={60} />
        <div className="field">
          <label htmlFor="pickupInfo">Onde e quando retirar (o cliente vê isso)</label>
          <textarea id="pickupInfo" name="pickupInfo" rows={3} maxLength={300} defaultValue={st.pickupInfo} placeholder="ex.: Rua Tal, 123, Centro, Itapira. Segunda a sexta, das 9h às 17h. Avisamos pelo WhatsApp quando estiver pronto." />
        </div>
        <div className="grid-2">
          <Input name="pickupCepFrom" label="CEP inicial da faixa" defaultValue={cep(st.pickupCepFrom)} maxLength={9} placeholder="13970-000" />
          <Input name="pickupCepTo" label="CEP final da faixa" defaultValue={cep(st.pickupCepTo)} maxLength={9} placeholder="13974-999" />
        </div>
        <button className="btn btn-sm btn-red">Salvar retirada</button>
      </form>
      <div className="card pad"><details className="edit"><summary>+ Nova tarifa</summary><RateForm /></details></div>
      {rates.map((r) => (
        <div className="card pad" key={r.id}>
          <details className="edit">
            <summary>{r.name} · {r.states} · {brl(r.price)} · {r.days} dias {!r.active && <span className="pill pill-pendente">inativa</span>}</summary>
            <RateForm r={r} />
            <form action={deleteRate} style={{ marginTop: 10 }}><input type="hidden" name="id" value={r.id} /><ConfirmButton message="Excluir esta tarifa?">Excluir</ConfirmButton></form>
          </details>
        </div>
      ))}
    </>
  );
}
