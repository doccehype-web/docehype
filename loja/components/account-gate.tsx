import Link from 'next/link';

/** Mostrado no lugar do questionário (Hype ID e Hype Box) para quem não tem cadastro completo. */
export function AccountGate({ voltar, logged, gaps, what }: { voltar: string; logged: boolean; gaps: string[]; what: string }) {
  return (
    <div className="card pad center" style={{ maxWidth: 520, margin: '18px auto 0' }}>
      <h2>{logged ? 'Falta pouco!' : 'Crie sua conta para continuar'}</h2>
      <p style={{ margin: '10px 0 16px' }}>{logged ? `Para ${what}, complete seu cadastro: ${gaps.join(', ')}.` : `Para ${what} é preciso estar cadastrado (nome completo, CPF e WhatsApp). É rapidinho.`}</p>
      <Link className="btn btn-red" href={`${logged ? '/conta/dados' : '/conta'}?voltar=${voltar}`}>{logged ? 'Completar cadastro' : 'Entrar ou criar conta'}</Link>
    </div>
  );
}
