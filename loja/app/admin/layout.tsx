import type { Metadata } from 'next';
import './admin.css';

export const metadata: Metadata = { title: { absolute: 'Painel | Doce Hype', template: '%s | Painel Doce Hype' }, robots: { index: false, follow: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
