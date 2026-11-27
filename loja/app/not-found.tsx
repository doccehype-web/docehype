import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="wrap section center" style={{ maxWidth: 620 }}>
      <img src="/brand/logo.png" alt="" style={{ height: 170, margin: '0 auto 20px' }} />
      <h1 className="title title-red">Ops! 404</h1>
      <p style={{ margin: '18px 0 24px', fontWeight: 800 }}>Alguém comeu esta página. Mas os doces continuam aqui.</p>
      <p style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}><Link href="/" className="btn">Ir para o início</Link><Link href="/produtos" className="btn btn-red">Ver os doces</Link></p>
    </div>
  );
}
