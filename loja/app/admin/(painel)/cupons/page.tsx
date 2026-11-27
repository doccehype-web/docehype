import type { Coupon } from '@prisma/client';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { brl, centsInput } from '@/lib/format';
import { deleteCoupon, saveCoupon } from '@/app/actions/admin';
import { ConfirmButton } from '@/components/admin/nav';
import { Check, Input, toLocalInput } from '@/components/admin/ui';

export const metadata = { title: 'Cupons' };

function CouponForm({ c }: { c?: Coupon }) {
  const form = `c${c?.id ?? 0}`;
  return (
    <form id={form} action={saveCoupon}>
      <input type="hidden" name="id" value={c?.id ?? 0} />
      <div className="grid-3">
        <Input form={form} name="code" label="Código" defaultValue={c?.code} required />
        <div className="field"><label htmlFor={`${form}-type`}>Tipo</label><select id={`${form}-type`} name="type" defaultValue={c?.type ?? 'percent'}><option value="percent">Percentual (%)</option><option value="fixed">Valor fixo (R$)</option><option value="free_shipping">Frete grátis</option></select></div>
        <Input form={form} name="value" label="Valor (% ou R$)" defaultValue={c ? (c.type === 'fixed' ? centsInput(c.value) : c.value || '') : ''} inputMode="decimal" />
        <Input form={form} name="minSubtotal" label="Compra mínima (R$)" defaultValue={c?.minSubtotal ? centsInput(c.minSubtotal) : ''} />
        <Input form={form} name="maxUses" label="Limite de usos" type="number" min={0} defaultValue={c?.maxUses ?? ''} />
        <div />
        <Input form={form} name="startsAt" label="Início" type="datetime-local" defaultValue={toLocalInput(c?.startsAt)} />
        <Input form={form} name="endsAt" label="Fim" type="datetime-local" defaultValue={toLocalInput(c?.endsAt)} />
      </div>
      <Check name="firstPurchase" label="Somente primeira compra" defaultChecked={c?.firstPurchase} />
      <Check name="active" label="Cupom ativo" defaultChecked={c?.active ?? true} />
      <button className="btn btn-sm">Salvar cupom</button>
    </form>
  );
}

export default async function Page() {
  await requireAdmin(true);
  const coupons = await db.coupon.findMany({ orderBy: { id: 'desc' } });
  return (
    <>
      <h1>Cupons e promoções</h1>
      <div className="card pad"><details className="edit"><summary>+ Novo cupom</summary><CouponForm /></details></div>
      {coupons.map((c) => (
        <div className="card pad" key={c.id}>
          <details className="edit">
            <summary>{c.code} · {c.type === 'percent' ? `${c.value}%` : c.type === 'fixed' ? brl(c.value) : 'frete grátis'} · {c.uses}{c.maxUses ? `/${c.maxUses}` : ''} usos <span className={`pill ${c.active ? 'pill-ok' : 'pill-pendente'}`}>{c.active ? 'ativo' : 'inativo'}</span></summary>
            <CouponForm c={c} />
            <form action={deleteCoupon} style={{ marginTop: 10 }}><input type="hidden" name="id" value={c.id} /><ConfirmButton message={`Excluir o cupom ${c.code}?`}>Excluir</ConfirmButton></form>
          </details>
        </div>
      ))}
    </>
  );
}
