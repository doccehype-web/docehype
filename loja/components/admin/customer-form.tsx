'use client';
import Link from 'next/link';
import { useActionState, useState } from 'react';
import { saveCustomerAdmin, type CustomerFormState } from '@/app/actions/customers';
import { IE_INDICATORS } from '@/lib/cadastro';
import { maskCep, maskCnpj, maskCpf, maskPhone } from '@/lib/mask';
import { Input } from './ui';

const mask = maskCep;

export type CustomerInitial = {
  id?: number; name?: string; phone?: string; email?: string | null; cpf?: string; personType?: string; companyName?: string; cnpj?: string; stateReg?: string; ieIndicator?: string; notes?: string;
};

export function CustomerForm({ initial = {} }: { initial?: CustomerInitial }) {
  const editing = !!initial.id;
  const [state, action, pending] = useActionState<CustomerFormState, FormData>(saveCustomerAdmin, {});
  // Campos controlados: o React 19 limpa formulários não controlados depois de cada envio, e um erro não pode apagar o que foi digitado.
  const [v, setV] = useState({
    name: initial.name ?? '', phone: maskPhone(initial.phone), email: initial.email ?? '', cpf: maskCpf(initial.cpf), personType: initial.personType === 'J' ? 'J' : 'F',
    companyName: initial.companyName ?? '', cnpj: maskCnpj(initial.cnpj), stateReg: initial.stateReg ?? '', ieIndicator: initial.ieIndicator ?? '9', notes: initial.notes ?? '',
    cep: '', street: '', number: '', complement: '', district: '', city: '', state: '',
  });
  const bind = (k: keyof typeof v, fmt?: (s: string) => string) => ({ value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setV((x) => ({ ...x, [k]: fmt ? fmt(e.target.value) : e.target.value })) });
  const company = v.personType === 'J';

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
      {editing && <input type="hidden" name="id" value={initial.id} />}
      <h2 style={{ marginBottom: 12 }}>{editing ? 'Editar cadastro' : 'Dados do cliente'}</h2>
      <fieldset style={{ border: 0, padding: 0, margin: '0 0 12px' }}>
        <legend style={{ fontWeight: 700, marginBottom: 6 }}>Tipo de cliente</legend>
        <label className="check" style={{ marginRight: 18 }}><input type="radio" name="personType" value="F" checked={!company} onChange={() => setV((x) => ({ ...x, personType: 'F' }))} /> Pessoa física</label>
        <label className="check"><input type="radio" name="personType" value="J" checked={company} onChange={() => setV((x) => ({ ...x, personType: 'J' }))} /> Pessoa jurídica (empresa)</label>
      </fieldset>
      <div className="grid-2">
        <Input name="name" label={company ? 'Nome fantasia / contato *' : 'Nome completo *'} required maxLength={100} autoComplete="off" {...bind('name')} />
        <Input name="phone" label="WhatsApp / telefone (com DDD)" inputMode="tel" placeholder="(19) 99999-9999" maxLength={20} {...bind('phone', maskPhone)} />
        <Input name="email" label="E-mail" type="email" maxLength={120} hint="Opcional. Sem e-mail, o cliente não recebe avisos do pedido." {...bind('email')} />
        <Input name="cpf" label={company ? 'CPF do responsável (opcional)' : 'CPF'} inputMode="numeric" maxLength={14} placeholder="000.000.000-00" hint={company ? undefined : 'Opcional. Necessário para emitir NF-e.'} {...bind('cpf', maskCpf)} />
      </div>
      {company && (
        <div className="grid-2">
          <Input name="companyName" label="Razão social *" maxLength={120} {...bind('companyName')} />
          <Input name="cnpj" label="CNPJ *" inputMode="numeric" maxLength={18} placeholder="00.000.000/0000-00" {...bind('cnpj', maskCnpj)} />
          <div className="field"><label htmlFor="ieIndicator">Inscrição estadual</label>
            <select id="ieIndicator" name="ieIndicator" value={v.ieIndicator} onChange={(e) => setV((x) => ({ ...x, ieIndicator: e.target.value }))}>{IE_INDICATORS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>
          </div>
          {v.ieIndicator === '1' && <Input name="stateReg" label="Número da inscrição estadual *" maxLength={20} {...bind('stateReg')} />}
        </div>
      )}
      {!editing && (
        <>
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
        </>
      )}
      <div className="field"><label htmlFor="cn">Observações internas (só a equipe vê)</label><textarea id="cn" name="notes" maxLength={1000} value={v.notes} onChange={(e) => setV((x) => ({ ...x, notes: e.target.value }))} /></div>
      {!editing && <p className="muted" style={{ margin: '4px 0 14px', fontSize: '.85rem' }}>O cliente é cadastrado sem senha e sem inscrição nas novidades (esse consentimento é dele). Se ele criar conta depois, o histórico continua.</p>}
      {state.error && <p className="alert alert-err">{state.error}{state.existingId && <> <Link href={`/admin/clientes/${state.existingId}`}>Abrir esse cliente</Link></>}</p>}
      <div style={{ display: 'flex', gap: 10 }}>
        <button className="btn btn-red" disabled={pending}>{pending ? 'Salvando...' : editing ? 'Salvar cadastro' : 'Cadastrar cliente'}</button>
        <Link href={editing ? `/admin/clientes/${initial.id}` : '/admin/clientes'} className="btn btn-white">Cancelar</Link>
      </div>
    </form>
  );
}
