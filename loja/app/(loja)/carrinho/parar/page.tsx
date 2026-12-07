import type { Metadata } from 'next';
import Link from 'next/link';
import { stopReminders } from '@/app/actions/carts';

export const metadata: Metadata = { title: 'Lembretes de carrinho', robots: { index: false } };

// Pede um clique: leitores de e-mail abrem links sozinhos e não podem descadastrar ninguém.
export default async function Page({ searchParams }: { searchParams: Promise<{ t?: string; ok?: string }> }) {
  const { t = '', ok } = await searchParams;
  return (
    <div className="wrap section">
      <div className="empty card">
        {ok ? (
          <><h1>Prontinho!</h1><p>Você não vai mais receber lembretes de carrinho.</p><p><Link href="/">Voltar para a loja</Link></p></>
        ) : (
          <>
            <h1>Parar de receber lembretes?</h1>
            <p>Os e-mails sobre os seus pedidos continuam chegando normalmente.</p>
            <form action={stopReminders}><input type="hidden" name="t" value={t} /><button className="btn btn-red" style={{ marginTop: 14 }}>Não quero mais lembretes</button></form>
          </>
        )}
      </div>
    </div>
  );
}
