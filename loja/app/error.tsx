'use client';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="wrap section center" style={{ maxWidth: 620 }}>
      <img src="/brand/logo.png" alt="" style={{ height: 150, margin: '0 auto 20px' }} />
      <h1 className="title title-red">Derreteu!</h1>
      <p style={{ margin: '18px 0 24px', fontWeight: 800 }}>Algo deu errado do nosso lado. Tente de novo.</p>
      <p style={{ display: 'flex', gap: 12, justifyContent: 'center' }}><button className="btn" onClick={reset}>Tentar de novo</button><a href="/" className="btn btn-red">Início</a></p>
    </div>
  );
}
