import { RecoverForm } from '@/components/account-forms';

export const metadata = { title: 'Esqueci minha senha', robots: { index: false } };

export default function Page() {
  return <div className="wrap section"><RecoverForm /></div>;
}
