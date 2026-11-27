import type { Metadata } from 'next';
import { getCustomer } from '@/lib/auth';
import { db } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { CheckoutForm, type Prefill } from './checkout-form';

export const metadata: Metadata = { title: 'Finalizar compra', robots: { index: false } };

export default async function Page() {
  const [c, s] = await Promise.all([getCustomer(), getSettings()]);
  const a = c ? await db.address.findFirst({ where: { customerId: c.id }, orderBy: { id: 'desc' } }) : null;
  const prefill: Prefill = c
    ? { name: c.name, email: c.email ?? '', phone: c.phone, cpf: c.cpf, ...(a ? { cep: a.cep, street: a.street, number: a.number, complement: a.complement, district: a.district, city: a.city, state: a.state } : {}) }
    : {};
  return (<><div className="wrap" style={{ paddingTop: 28 }}><h1 className="title">Finalizar compra</h1></div><CheckoutForm prefill={prefill} logged={!!c} boleto={s.boletoEnabled === '1'} /></>);
}
