'use client';
import Link from 'next/link';
import { useActionState } from 'react';
import { addAddress, login, register, saveProfile } from '@/app/actions/account';
import { Feedback } from './forms';

export function Field({ name, label, ...props }: { name: string; label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return <div className="field"><label htmlFor={`a-${props.form ?? ''}${name}`}>{label}</label><input id={`a-${props.form ?? ''}${name}`} name={name} {...props} /></div>;
}

export function LoginForm() {
  const [state, action, pending] = useActionState(login, {});
  return (
    <form action={action} className="card pad">
      <h2 style={{ marginBottom: 14 }}>Já sou da Hype</h2>
      <div className="field"><label htmlFor="l-email">E-mail</label><input id="l-email" name="email" type="email" required autoComplete="email" /></div>
      <div className="field"><label htmlFor="l-pass">Senha</label><input id="l-pass" name="password" type="password" required autoComplete="current-password" /></div>
      <button className="btn btn-red btn-block" disabled={pending}>Entrar</button>
      <Feedback state={state} />
      <p className="muted" style={{ fontSize: '.86rem', marginTop: 10 }}>Esqueceu a senha? <Link href="/contato">Fale com a gente</Link>.</p>
    </form>
  );
}

export function RegisterForm() {
  const [state, action, pending] = useActionState(register, {});
  return (
    <form action={action} className="card pad">
      <h2 style={{ marginBottom: 14 }}>Criar conta</h2>
      <div className="field"><label htmlFor="r-n">Nome completo</label><input id="r-n" name="name" required autoComplete="name" /></div>
      <div className="field"><label htmlFor="r-e">E-mail</label><input id="r-e" name="email" type="email" required autoComplete="email" /></div>
      <div className="field"><label htmlFor="r-p">Senha (mínimo 8 caracteres)</label><input id="r-p" name="password" type="password" minLength={8} required autoComplete="new-password" /></div>
      <div className="field"><label htmlFor="r-o">Código de um pedido (só se já comprou sem conta)</label><input id="r-o" name="orderCode" placeholder="DH..." /></div>
      <label className="check"><input type="checkbox" name="consent" required /><span>Aceito a <Link href="/politicas/politica-de-privacidade">política de privacidade</Link> e o tratamento dos meus dados (LGPD).</span></label>
      <label className="check" style={{ margin: '8px 0 14px' }}><input type="checkbox" name="news" /><span>Quero receber novidades.</span></label>
      <button className="btn btn-block" disabled={pending}>Criar minha conta</button>
      <Feedback state={state} />
    </form>
  );
}

export function ProfileForm({ c }: { c: { name: string; email: string; phone: string; cpf: string; acceptsNews: boolean } }) {
  const [state, action, pending] = useActionState(saveProfile, {});
  return (
    <form action={action} className="card pad">
      <h2 style={{ marginBottom: 14 }}>Dados pessoais</h2>
      <div className="grid-2">
        <Field name="name" label="Nome" defaultValue={c.name} required />
        <Field name="email" label="E-mail" defaultValue={c.email} readOnly />
        <Field name="phone" label="Telefone" defaultValue={c.phone} />
        <Field name="cpf" label="CPF" defaultValue={c.cpf} />
      </div>
      <label className="check" style={{ marginBottom: 14 }}><input type="checkbox" name="news" defaultChecked={c.acceptsNews} /> Receber novidades por e-mail</label>
      <button className="btn" disabled={pending}>Salvar</button>
      <Feedback state={state} />
    </form>
  );
}

export function AddressForm() {
  const [state, action, pending] = useActionState(addAddress, {});
  return (
    <form action={action} className="card pad">
      <h2 style={{ marginBottom: 14 }}>Novo endereço</h2>
      <div className="grid-3"><Field name="label" label="Apelido" placeholder="Casa" /><Field name="cep" label="CEP" required /><Field name="state" label="UF" maxLength={2} required /></div>
      <Field name="street" label="Rua" required />
      <div className="grid-3"><Field name="number" label="Número" required /><Field name="complement" label="Complemento" /><Field name="district" label="Bairro" required /></div>
      <Field name="city" label="Cidade" required />
      <button className="btn" disabled={pending}>Adicionar</button>
      <Feedback state={state} />
    </form>
  );
}
