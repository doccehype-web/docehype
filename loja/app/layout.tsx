import type { Metadata, Viewport } from 'next';
import { Lilita_One, Lobster_Two, Nunito } from 'next/font/google';
import './globals.css';

const display = Lilita_One({ weight: '400', subsets: ['latin'], variable: '--font-display' });
const script = Lobster_Two({ weight: '700', style: 'italic', subsets: ['latin'], variable: '--font-script' });
const body = Nunito({ subsets: ['latin'], variable: '--font-body' });

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL || 'http://localhost:3000'),
  title: { default: 'Doce Hype | Doces importados e virais da internet', template: '%s | Doce Hype' },
  description: 'Loja de doces importados: Kinder, Monster, Fanta, Pop-Tarts, doces coreanos e os virais da internet. Envio para todo o Brasil.',
  openGraph: { siteName: 'Doce Hype', locale: 'pt_BR', type: 'website', images: ['/media/banners/ofertas.webp'] },
};
export const viewport: Viewport = { themeColor: '#dc8433' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${display.variable} ${script.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}
