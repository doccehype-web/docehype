import type { Metadata } from 'next';
import Link from 'next/link';
import { getCustomer } from '@/lib/auth';
import { LoginForm, RegisterForm } from '@/components/account-forms';
import { logout } from '@/app/actions/account';
import { safeReturn } from '@/lib/cadastro';

export const metadata: Metadata = { title: 'Minha conta', robots: { index: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ voltar?: string }> }) {
  const c = await getCustomer();
  const voltar = safeReturn((await searchParams).voltar, '');
  if (!c)
    return (<div className="wrap section" style={{ maxWidth: 920 }}><h1 className="title" style={{ marginBottom: 26 }}>Minha conta</h1><div className="auth"><LoginForm voltar={voltar} /><RegisterForm voltar={voltar} /></div></div>);
  return (
    <div className="wrap section" style={{ maxWidth: 760 }}>
      <h1 className="title" style={{ marginBottom: 26 }}>Oi, {c.name.split(' ')[0]}!</h1>
      <div className="auth">
        <Link href="/conta/pedidos" className="card pad btn" style={{ borderRadius: 18, padding: 30 }}>📦 Meus pedidos</Link>
        <Link href="/conta/dados" className="card pad btn btn-cream" style={{ borderRadius: 18, padding: 30 }}>👤 Dados e endereços</Link>
      </div>
      <form action={logout} style={{ marginTop: 26 }}><button className="btn btn-white btn-sm">Sair da conta</button></form>
    </div>
  );
}
