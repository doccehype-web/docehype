// Envio de e-mail pelo Resend, com a chave e o remetente de Admin → Integrações.
// Nunca derruba quem chamou: sem chave ou com erro, registra no log e segue.
import { getSecret } from './integrations';

// RESEND_API_URL existe só para testar com um servidor falso; em produção fica o endereço oficial.
const RESEND_URL = process.env.RESEND_API_URL || 'https://api.resend.com';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export async function sendEmail({ to, subject, html }: { to: string; subject: string; html: string }): Promise<{ ok: boolean; skipped?: boolean }> {
  const [key, from] = await Promise.all([getSecret('RESEND_API_KEY'), getSecret('emailFrom')]);
  if (!key || !from) return { ok: false, skipped: true };
  try {
    const r = await fetch(`${RESEND_URL}/emails`, {
      method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject, html }), signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) { console.error('[email] Resend respondeu', r.status, (await r.text().catch(() => '')).slice(0, 200)); return { ok: false }; }
    return { ok: true };
  } catch (e) {
    console.error('[email] falha de rede:', (e as Error).message);
    return { ok: false };
  }
}

/** Boas-vindas ao Hype Club, com o convite para o grupo do WhatsApp. */
export function welcomeEmail(opts: { name?: string; storeName: string; groupUrl: string; siteUrl: string }) {
  const hi = opts.name?.trim() ? `Oi, ${esc(opts.name.trim().split(/\s+/)[0])}!` : 'Oi!';
  const group = opts.groupUrl
    ? `<p style="margin:24px 0"><a href="${esc(opts.groupUrl)}" style="background:#25d366;color:#24130a;font-weight:800;text-decoration:none;padding:14px 26px;border-radius:99px;border:3px solid #24130a;display:inline-block">Entrar no grupo do WhatsApp</a></p><p>Lá a gente avisa primeiro dos lançamentos, das ofertas e do que acabou de chegar.</p>`
    : '';
  const site = opts.siteUrl ? `<p><a href="${esc(opts.siteUrl)}" style="color:#c42d06;font-weight:800">Ver a loja</a></p>` : '';
  return {
    subject: `Bem-vindo ao Hype Club da ${opts.storeName}! 🍬`,
    html: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:auto;padding:24px;background:#fff7e6;color:#24130a;border:3px solid #24130a;border-radius:18px"><h1 style="margin:0 0 12px">${hi} Você entrou pro clube da Hype 🎉</h1><p>Seu e-mail está na lista. Daqui pra frente você recebe novidades, sabores importados e ofertas que valem a pena provar.</p>${group}${site}<p style="font-size:12px;color:#5a3d2b;margin-top:28px">Você recebeu este e-mail porque se cadastrou no site da ${esc(opts.storeName)}. Para sair da lista, é só responder este e-mail.</p></div>`,
  };
}
