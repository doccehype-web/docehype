'use client';
import Link from 'next/link';
import { useActionState, useState } from 'react';
import { createCustomerAdmin, type CustomerFormState } from '@/app/actions/customers';
import { Input } from './ui';

const mask = (v: string) => v.replace(/\D/g, '').slice(0, 8).replace(/^(\d{5})(\d)/, '$1-$2');
const EMPTY = { name: '', phone: '', email: '', cpf: '', cep: '', street: '', number: '', complement: '', district: '', city: '', state: '' };

export function CustomerForm() {
  const [state, action, pending] = useActionState<CustomerFormState, FormData>(createCustomerAdmin, {});
  // Campos controlados: o React 19 limpa formulários não controlados depois de cada envio, e um erro não pode apagar o que foi digitado.
  const [v, setV] = useState(EMPTY);
  const bind = (k: keyof typeof EMPTY) => ({ value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setV((x) => ({ ...x, [k]: e.target.value })) });

  async function lookup(raw: string) {
    const digits = raw.replace(/\D/g, '');
    setV((x) => ({ ...x, cep: mask(raw) }));
    if (digits.length !== 8) return;
    try {
      const d = await (await fetch(`https://viacep.com.br/ws/${digits}/json/`)).json();
      if (!d.erro) setV((x) => ({ ...x, street: d.logradouro || x.street, district: d.bairro || x.district, city: d.localidade || x.city, state: d.uf || x.state }));
    } catch { /* a equipe digita o endereço */ }
  }

  return (
    <form action={action} className="card pad" style={{ maxWidth: 760 }}>
      <h2 style={{ marginBottom: 12 }}>Dados do cliente</h2>
      <div className="grid-2">
        <Input name="name" label="Nome completo *" required maxLength={100} autoComplete="off" {...bind('name')} />
        <Input name="phone" label="WhatsApp / telefone (com DDD)" inputMode="tel" placeholder="(19) 99999-9999" maxLength={20} {...bind('phone')} />
        <Input name="email" label="E-mail" type="email" maxLength={120} hint="Opcional. Sem e-mail, o cliente não recebe avisos do pedido." {...bind('email')} />
        <Input name="cpf" label="CPF" inputMode="numeric" maxLength={14} hint="Opcional. Necessário para emitir NF-e." {...bind('cpf')} />
      </div>
      <h2 style={{ margin: '18px 0 12px' }}>Endereço <small className="muted">(opcional)</small></h2>
      <div className="grid-2">
        <Input name="cep" label="CEP" inputMode="numeric" placeholder="00000-000" maxLength={9} value={v.cep} onChange={(e) => lookup(e.target.value)} />
        <Input name="street" label="Rua" maxLength={150} {...bind('street')} />
        <Input name="number" label="Número" maxLength={20} {...bind('number')} />
        <Input name="complement" label="Complemento" maxLength={80} {...bind('complement')} />
        <Input name="district" label="Bairro" maxLength={80} {...bind('district')} />
        <Input name="city" label="Cidade" maxLength={80} {...bind('city')} />
        <Input name="state" label="UF" maxLength={2} value={v.state} onChange={(e) => setV((x) => ({ ...x, state: e.target.value.toUpperCase().slice(0, 2) }))} />
      </div>
      <p className="muted" style={{ margin: '4px 0 14px', fontSize: '.85rem' }}>O cliente é cadastrado sem senha e sem inscrição nas novidades (esse consentimento é dele). Se ele criar conta depois, o histórico continua.</p>
      {state.error && <p className="alert alert-err">{state.error}{state.existingId && <> <Link href={`/admin/clientes/${state.existingId}`}>Abrir esse cliente</Link></>}</p>}
      <div style={{ display: 'flex', gap: 10 }}>
        <button className="btn btn-red" disabled={pending}>{pending ? 'Salvando...' : 'Cadastrar cliente'}</button>
        <Link href="/admin/clientes" className="btn btn-white">Cancelar</Link>
      </div>
    </form>
  );
}
