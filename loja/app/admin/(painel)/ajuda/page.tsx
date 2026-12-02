import { ExternalLink } from 'lucide-react';
import { requireAdmin } from '@/lib/auth';

export const metadata = { title: 'Ajuda' };

export default async function Page() {
  await requireAdmin();
  return (
    <>
      <div className="adm-title">
        <h1>Ajuda: manual do painel</h1>
        <a className="btn btn-sm" href="/admin/ajuda/manual" target="_blank">Abrir em tela cheia <ExternalLink className="ic" aria-hidden /></a>
      </div>
      <p className="muted" style={{ marginBottom: 12 }}>Passo a passo com prints: produtos, categorias, clientes, pedidos e nota fiscal (Bling).</p>
      <iframe src="/admin/ajuda/manual" title="Manual do painel" style={{ width: '100%', height: 'calc(100vh - 170px)', minHeight: 520, border: '2px solid #e8d4ae', borderRadius: 12, background: '#fff' }} />
    </>
  );
}
