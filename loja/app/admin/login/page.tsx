import { redirect } from 'next/navigation';
import { getAdmin } from '@/lib/auth';
import { adminLogin } from '@/app/actions/admin';

export const metadata = { title: 'Entrar' };

export default async function Page({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  if (await getAdmin()) redirect('/admin');
  const { erro } = await searchParams;
  return (
    <main className="adm-login login-screen">
      <form action={adminLogin} className="card pad login-box">
        <img src="/brand/logo.png" alt="Doce Hype" style={{ width: 180, margin: '0 auto 16px' }} />
        <h1 className="center" style={{ marginBottom: 16 }}>Painel da Hype</h1>
        {erro && <p className="alert alert-err">{erro.slice(0, 200)}</p>}
        <div className="field"><label htmlFor="email">E-mail</label><input id="email" name="email" type="email" required autoComplete="username" /></div>
        <div className="field"><label htmlFor="password">Senha</label><input id="password" name="password" type="password" required autoComplete="current-password" /></div>
        <div className="field"><label htmlFor="code">Código do autenticador <small className="muted">(só se você ativou o 2FA)</small></label><input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="000000" /></div>
        <button className="btn btn-red btn-block">Entrar</button>
      </form>
    </main>
  );
}
