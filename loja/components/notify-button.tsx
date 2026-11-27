import { MessageCircle } from 'lucide-react';
import { whatsappLink } from '@/lib/whatsapp';

/** Texto que chega no WhatsApp da loja quando o cliente clica em "Avise-me quando chegar". */
export function notifyMessage(name: string, url?: string) {
  return [`Oi! Eu vi esse produto na loja, está esgotado e me avise quando ele chegar:`, name, url?.startsWith('https://') ? url : ''].filter(Boolean).join('\n');
}

/** Botão verde de WhatsApp para produto esgotado. Abre a conversa já com o nome do produto. */
export function NotifyButton({ phone, name, url, className = '' }: { phone: string; name: string; url?: string; className?: string }) {
  return (
    <a className={`btn btn-wa btn-block ${className}`.trim()} target="_blank" rel="noopener noreferrer" href={whatsappLink(phone, notifyMessage(name, url))}>
      <MessageCircle className="ic" aria-hidden /> Avise-me quando chegar
    </a>
  );
}
