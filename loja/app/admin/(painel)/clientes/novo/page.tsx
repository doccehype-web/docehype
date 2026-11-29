import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { CustomerForm } from '@/components/admin/customer-form';

export const metadata = { title: 'Cadastrar cliente' };

export default async function Page() {
  await requireAdmin();
  return (
    <>
      <p><Link href="/admin/clientes"><ArrowLeft className="ic" aria-hidden /> Clientes</Link></p>
      <h1>Cadastrar cliente</h1>
      <CustomerForm />
    </>
  );
}
