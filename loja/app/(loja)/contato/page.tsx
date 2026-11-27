import type { Metadata } from 'next';
import { getSettings } from '@/lib/settings';
import { ContactForm } from '@/components/forms';

export const metadata: Metadata = { title: 'Contato e suporte', alternates: { canonical: '/contato' } };

export default async function Page() {
  const s = await getSettings();
  return (
    <div className="wrap section" style={{ maxWidth: 980 }}>
      <h1 className="title" style={{ marginBottom: 26 }}>Fale com a Hype</h1>
      <div className="auth">
        <div className="card pad">
          <h2 style={{ marginBottom: 12 }}>Atendimento</h2>
          <p>💬 <a href={`https://wa.me/${s.whatsapp}`} target="_blank" rel="noopener">WhatsApp {s.phone}</a></p>
          <p>✉️ <a href={`mailto:${s.email}`}>{s.email}</a></p>
          <p>📸 <a href={`https://instagram.com/${s.instagram}`} target="_blank" rel="noopener">@{s.instagram}</a></p>
          {s.hours && <p>🕘 {s.hours}</p>}
          <p style={{ marginTop: 14 }}>{s.legalName}<br />CNPJ {s.cnpj}<br />{s.address}</p>
        </div>
        <div className="card pad"><ContactForm /></div>
      </div>
    </div>
  );
}
