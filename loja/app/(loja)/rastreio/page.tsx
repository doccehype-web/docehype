import { TrackForm } from '@/components/track-form';

export const metadata = { title: 'Rastrear pedido', description: 'Acompanhe seu pedido da Doce Hype: status, nota fiscal e código de rastreio.', alternates: { canonical: '/rastreio' } };

export default function Page() {
  return <div className="wrap section"><TrackForm /></div>;
}
