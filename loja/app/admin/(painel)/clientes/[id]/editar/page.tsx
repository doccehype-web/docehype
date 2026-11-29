import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { CustomerForm } from '@/components/admin/customer-form';

export const metadata = { title: 'Editar cliente' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const c = await db.customer.findUnique({ where: { id: Number((await params).id) || 0 } });
  if (!c) notFound();
  return (
    <>
      <p><Link href={`/admin/clientes/${c.id}`}><ArrowLeft className="ic" aria-hidden /> {c.name}</Link></p>
      <h1>Editar cadastro</h1>
      <CustomerForm initial={{ id: c.id, name: c.name, phone: c.phone, email: c.email, cpf: c.cpf, personType: c.personType, companyName: c.companyName, cnpj: c.cnpj, stateReg: c.stateReg, ieIndicator: c.ieIndicator, notes: c.notes }} />
    </>
  );
}
