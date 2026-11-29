import { ResetForm } from '@/components/account-forms';

export const metadata = { title: 'Criar nova senha', robots: { index: false }, referrer: 'no-referrer' as const };

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return <div className="wrap section"><ResetForm token={String(token ?? '').slice(0, 100)} /></div>;
}
