'use client';
import Link from 'next/link';
import { useActionState } from 'react';
import { addAddress, login, register, requestReset, resetPassword, saveProfile } from '@/app/actions/account';
import { Feedback } from './forms';
import { MaskedInput } from './masked-input';

export function Field({ name, label, ...props }: { name: string; label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return <div className="field"><label htmlFor={`a-${props.form ?? ''}${name}`}>{label}</label><input id={`a-${props.form ?? ''}${name}`} name={name} {...props} /></div>;
}

export function LoginForm({ voltar = '' }: { voltar?: string }) {
  const [state, action, pending] = useActionState(login, {});
  return (
    <form action={action} className="card pad">
      <h2 style={{ marginBottom: 14 }}>Já sou da Hype</h2>
      <input type="hidden" name="voltar" value={voltar} />
      <div className="field"><label htmlFor="l-email">E-mail</label><input id="l-email" name="email" type="email" required autoComplete="email" /></div>
      <div className="field"><label htmlFor="l-pass">Senha</label><input id="l-pass" name="password" type="password" required autoComplete="current-password" /></div>
      <button className="btn btn-red btn-block" disabled={pending}>Entrar</button>
      <Feedback state={state} />
      <p className="muted" style={{ fontSize: '.86rem', marginTop: 10 }}>Esqueceu a senha? <Link href="/conta/recuperar">Criar uma nova</Link>.</p>
    </form>
  );
}

export function RegisterForm({ voltar = '' }: { voltar?: string }) {
  const [state, action, pending] = useActionState(register, {});
  return (
    <form action={action} className="card pad">
      <h2 style={{ marginBottom: 14 }}>Criar conta</h2>
      <input type="hidden" name="voltar" value={voltar} />
      <div className="field"><label htmlFor="r-n">Nome completo</label><input id="r-n" name="name" required autoComplete="name" placeholder="Nome e sobrenome" /></div>
      <div className="field"><label htmlFor="r-cpf">CPF (para a nota fiscal)</label><MaskedInput mask="cpf" id="r-cpf" name="cpf" required /></div>
      <div className="field"><label htmlFor="r-tel">WhatsApp com DDD</label><MaskedInput mask="phone" id="r-tel" name="phone" required /></div>
      <div className="field"><label htmlFor="r-e">E-mail</label><input id="r-e" name="email" type="email" required autoComplete="email" /></div>
      <div className="field"><label htmlFor="r-p">Senha (mínimo 8 caracteres)</label><input id="r-p" name="password" type="password" minLength={8} required autoComplete="new-password" /></div>
      <label className="check"><input type="checkbox" name="consent" required /><span>Aceito a <Link href="/politicas/politica-de-privacidade">política de privacidade</Link> e o tratamento dos meus dados (LGPD).</span></label>
      <label className="check" style={{ margin: '8px 0 14px' }}><input type="checkbox" name="news" /><span>Quero receber novidades.</span></label>
      <button className="btn btn-block" disabled={pending}>Criar minha conta</button>
      <Feedback state={state} />
    </form>
  );
}

export function ProfileForm({ c, voltar = '' }: { c: { name: string; email: string; phone: string; cpf: string; acceptsNews: boolean }; voltar?: string }) {
  const [state, action, pending] = useActionState(saveProfile, {});
  return (
    <form action={action} className="card pad">
      <h2 style={{ marginBottom: 14 }}>Dados pessoais</h2>
      <input type="hidden" name="voltar" value={voltar} />
      <div className="grid-2">
        <Field name="name" label="Nome completo" defaultValue={c.name} required />
        <Field name="email" label="E-mail" defaultValue={c.email} readOnly />
        <div className="field"><label htmlFor="a-phone">WhatsApp com DDD</label><MaskedInput mask="phone" id="a-phone" name="phone" defaultValue={c.phone} required /></div>
        <div className="field"><label htmlFor="a-cpf">CPF</label><MaskedInput mask="cpf" id="a-cpf" name="cpf" defaultValue={c.cpf} required /></div>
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
      <div className="grid-3"><Field name="label" label="Apelido" placeholder="Casa" /><div className="field"><label htmlFor="a-cep">CEP</label><MaskedInput mask="cep" id="a-cep" name="cep" required /></div><Field name="state" label="UF" maxLength={2} required /></div>
      <Field name="street" label="Rua" required />
      <div className="grid-3"><Field name="number" label="Número" required /><Field name="complement" label="Complemento" /><Field name="district" label="Bairro" required /></div>
      <Field name="city" label="Cidade" required />
      <button className="btn" disabled={pending}>Adicionar</button>
      <Feedback state={state} />
    </form>
  );
}

export function RecoverForm() {
  const [state, action, pending] = useActionState(requestReset, {});
  return (
    <form action={action} className="card pad" style={{ maxWidth: 460, margin: '0 auto' }}>
      <h1 style={{ fontSize: '1.7rem', marginBottom: 10 }}>Esqueci minha senha</h1>
      <p className="muted" style={{ marginBottom: 14 }}>Digite o e-mail da sua conta e enviamos um link para você criar uma nova senha.</p>
      <div className="field"><label htmlFor="rc-e">E-mail</label><input id="rc-e" name="email" type="email" required autoComplete="email" /></div>
      <button className="btn btn-red btn-block" disabled={pending}>Enviar link</button>
      <Feedback state={state} />
      <p style={{ marginTop: 12 }}><Link href="/conta">← Voltar para entrar</Link></p>
    </form>
  );
}

export function ResetForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(resetPassword, {});
  return (
    <form action={action} className="card pad" style={{ maxWidth: 460, margin: '0 auto' }}>
      <h1 style={{ fontSize: '1.7rem', marginBottom: 10 }}>Criar nova senha</h1>
      <input type="hidden" name="token" value={token} />
      <div className="field"><label htmlFor="rs-p">Nova senha (mínimo 8 caracteres)</label><input id="rs-p" name="password" type="password" minLength={8} required autoComplete="new-password" /></div>
      <div className="field"><label htmlFor="rs-a">Repita a senha</label><input id="rs-a" name="again" type="password" minLength={8} required autoComplete="new-password" /></div>
      <button className="btn btn-red btn-block" disabled={pending}>Salvar nova senha</button>
      <Feedback state={state} />
      {state.error && <p style={{ marginTop: 12 }}><Link href="/conta/recuperar">Pedir um novo link</Link></p>}
    </form>
  );
}
