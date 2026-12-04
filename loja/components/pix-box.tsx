'use client';
// Pix direto na página do pedido: QR Code + "copia e cola". Confere o pagamento sozinho a cada poucos segundos.
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

export function PixBox({ code, qrBase64, total, expiresAt }: { code: string; qrBase64: string; total: string; expiresAt: string | null }) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let n = 0;
    const t = setInterval(() => { if (++n > 360) clearInterval(t); else router.refresh(); }, 5000); // até ~30 min
    return () => clearInterval(t);
  }, [router]);
  async function copy() {
    try { await navigator.clipboard.writeText(code); }
    catch { const el = document.getElementById('pix-code') as HTMLTextAreaElement | null; el?.select(); document.execCommand('copy'); }
    setCopied(true); setTimeout(() => setCopied(false), 2500);
  }
  return (
    <div className="pixbox" style={{ textAlign: 'center', margin: '14px 0' }}>
      <p style={{ fontWeight: 800, fontSize: '1.1rem' }}>Pague {total} com Pix</p>
      {qrBase64 && <img src={`data:image/png;base64,${qrBase64}`} alt="QR Code do Pix" width={240} height={240} style={{ margin: '10px auto', background: '#fff', padding: 8, borderRadius: 12, border: '2px solid #2b1a10' }} />}
      <ol style={{ textAlign: 'left', maxWidth: 420, margin: '8px auto', paddingLeft: 20, lineHeight: 1.6 }}>
        <li>Abra o app do seu banco e escolha <b>Pix → Pagar com QR Code</b> (ou <b>Pix Copia e Cola</b>).</li>
        <li>Aponte a câmera para o QR Code acima ou cole o código abaixo.</li>
        <li>Confira o valor e confirme. Esta página atualiza sozinha quando o pagamento cair.</li>
      </ol>
      <textarea id="pix-code" readOnly value={code} rows={3} onFocus={(e) => e.currentTarget.select()} aria-label="Código Pix copia e cola" style={{ width: '100%', maxWidth: 420, fontSize: '.8rem', padding: 8, borderRadius: 10, border: '2px solid #2b1a10' }} />
      <div><button type="button" className="btn btn-lime" onClick={copy} style={{ marginTop: 8 }}>{copied ? '✅ Código copiado!' : '📋 Copiar código Pix'}</button></div>
      {expiresAt && <p className="muted" style={{ marginTop: 8, fontSize: '.84rem' }}>O código vale até {new Date(expiresAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}.</p>}
    </div>
  );
}
