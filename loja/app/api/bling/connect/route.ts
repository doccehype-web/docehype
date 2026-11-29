// Inicia a conexão com o Bling: só administrador logado. Guarda um "state" aleatório em cookie
// (confere no retorno, para ninguém forjar um link de autorização) e leva ao Bling.
import { randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { getAdmin } from '@/lib/auth';
import { authorizeUrl, publicUrl } from '@/lib/bling';
import { getSecret } from '@/lib/integrations';

export const dynamic = 'force-dynamic';
const back = (req: Request, msg: string) => Response.redirect(publicUrl(`/admin/integracoes?erro=${encodeURIComponent(msg)}#bling`, req), 303);

export async function GET(req: Request) {
  const me = await getAdmin();
  if (!me || me.role !== 'admin') return Response.redirect(publicUrl('/admin/login', req), 303);
  const id = await getSecret('BLING_CLIENT_ID');
  if (!id || !(await getSecret('BLING_CLIENT_SECRET'))) return back(req, 'Salve o Client ID e o Client Secret do Bling antes de conectar.');
  const state = randomBytes(24).toString('hex');
  (await cookies()).set('dh_bling_state', state, { httpOnly: true, sameSite: 'lax', secure: (process.env.SITE_URL ?? '').startsWith('https://'), path: '/api/bling', maxAge: 600 });
  return Response.redirect(authorizeUrl(id, state), 303);
}
