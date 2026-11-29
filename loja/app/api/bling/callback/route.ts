// Retorno do Bling depois que o administrador autoriza. Confere o login, o "state" e troca o código por tokens.
import { timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { getAdmin } from '@/lib/auth';
import { audit } from '@/lib/audit';
import { connectWithCode, publicUrl } from '@/lib/bling';

export const dynamic = 'force-dynamic';
const to = (req: Request, type: 'ok' | 'erro', msg: string) => Response.redirect(publicUrl(`/admin/integracoes?${type}=${encodeURIComponent(msg)}#bling`, req), 303);
const same = (a: string, b: string) => a.length > 0 && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export async function GET(req: Request) {
  const me = await getAdmin();
  if (!me || me.role !== 'admin') return Response.redirect(publicUrl('/admin/login', req), 303);
  const jar = await cookies();
  const expected = jar.get('dh_bling_state')?.value ?? '';
  jar.delete('dh_bling_state');
  const q = new URL(req.url).searchParams;
  if (q.get('error')) return to(req, 'erro', `O Bling não autorizou a conexão (${(q.get('error_description') || q.get('error') || '').slice(0, 120)}).`);
  if (!same(q.get('state') ?? '', expected)) return to(req, 'erro', 'A autorização expirou ou não veio deste painel. Clique em "Conectar ao Bling" de novo.');
  const code = q.get('code') ?? '';
  if (!code) return to(req, 'erro', 'O Bling não enviou o código de autorização. Tente de novo.');
  try {
    await connectWithCode(code);
  } catch (e) {
    return to(req, 'erro', (e as Error).message || 'Não foi possível concluir a conexão com o Bling.');
  }
  await audit(me, 'integracao_salva', 'bling: conta autorizada (OAuth)');
  return to(req, 'ok', 'Bling conectado! Agora é possível enviar pedidos e notas pela loja.');
}
