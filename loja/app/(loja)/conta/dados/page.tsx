import type { Metadata } from 'next';
import Link from 'next/link';
import { requireCustomer } from '@/lib/auth';
import { db } from '@/lib/db';
import { AddressForm, ProfileForm } from '@/components/account-forms';
import { removeAddress } from '@/app/actions/account';
import { profileGaps, safeReturn } from '@/lib/cadastro';

export const metadata: Metadata = { title: 'Meus dados', robots: { index: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ voltar?: string }> }) {
  const c = await requireCustomer();
  const voltar = safeReturn((await searchParams).voltar, '');
  const gaps = profileGaps(c);
  const addresses = await db.address.findMany({ where: { customerId: c.id } });
  return (
    <div className="wrap section" style={{ maxWidth: 820, display: 'grid', gap: 24 }}>
      <h1 className="title">Meus dados</h1>
      {gaps.length > 0 && <p className="alert" role="status">Complete seu cadastro para continuar: falta {gaps.join(', ')}.</p>}
      <ProfileForm voltar={voltar} c={{ name: c.name, email: c.email ?? '', phone: c.phone, cpf: c.cpf, acceptsNews: c.acceptsNews }} />
      {addresses.map((a) => (
        <div className="card pad" key={a.id}>
          <strong>{a.label}</strong>: {a.street}, {a.number} {a.complement} · {a.district} · {a.city}/{a.state} · {a.cep}
          <form action={removeAddress}><input type="hidden" name="id" value={a.id} /><button className="linkbtn">remover</button></form>
        </div>
      ))}
      <AddressForm />
      <p>Para pedir acesso, correção ou exclusão dos seus dados (LGPD), <Link href="/contato">fale com a gente</Link>.</p>
      <p><Link href="/conta">← Voltar</Link></p>
    </div>
  );
}
