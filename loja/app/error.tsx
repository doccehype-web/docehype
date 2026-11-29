'use client';
import { useEffect } from 'react';

// Depois de uma publicação nova, quem estava com a página aberta ainda tem os botões da versão antiga:
// o servidor responde "Server action not found" e dava tela de erro até a pessoa recarregar na mão.
// Aqui a página recarrega sozinha (uma vez) e o botão "Tentar de novo" também recarrega de verdade.
const STALE = /server action|failed to find|older or newer deployment|chunkloaderror|loading chunk/i;

export default function ErrorPage({ error }: { error: Error & { digest?: string } }) {
  const stale = STALE.test(`${error?.name ?? ''} ${error?.message ?? ''}`);
  useEffect(() => {
    if (!stale) return;
    try {
      if (sessionStorage.getItem('dh-reloaded')) return;
      sessionStorage.setItem('dh-reloaded', '1');
    } catch { /* sem sessionStorage: o botão resolve */ }
    window.location.reload();
  }, [stale]);

  return (
    <div className="wrap section center" style={{ maxWidth: 620 }}>
      <img src="/brand/logo.png" alt="" style={{ height: 150, margin: '0 auto 20px' }} />
      <h1 className="title title-red">Derreteu!</h1>
      <p style={{ margin: '18px 0 24px', fontWeight: 800 }}>
        {stale ? 'A loja acabou de ser atualizada. Recarregue a página para continuar.' : 'Algo deu errado do nosso lado. Tente de novo.'}
      </p>
      <p style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
        <button className="btn" onClick={() => { try { sessionStorage.removeItem('dh-reloaded'); } catch { /* ok */ } window.location.reload(); }}>Tentar de novo</button>
        <a href="/" className="btn btn-red">Início</a>
      </p>
    </div>
  );
}
