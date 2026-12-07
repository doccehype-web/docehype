// Recebe o aviso de "página vista" da loja. Sempre responde vazio: medir nunca pode atrapalhar a navegação.
import { cookies } from 'next/headers';
import { clientIp, rateLimit } from '@/lib/auth';
import { recordVisit } from '@/lib/analytics';
import { maybeRemind } from '@/lib/carts';

export async function POST(req: Request) {
  const done = new Response(null, { status: 204 });
  try {
    if (!req.headers.get('content-type')?.includes('application/json')) return done;
    if (req.headers.get('sec-fetch-site') === 'cross-site') return done;
    if ((await cookies()).get('dh_admin')) return done; // a equipe logada no painel não entra na conta
    const ip = await clientIp();
    if (!(await rateLimit(`visit:${ip}`, 300, 600))) return done;
    const b = await req.json().catch(() => null);
    if (!b) return done;
    await recordVisit({ ip, ua: req.headers.get('user-agent') ?? '', path: String(b.path ?? ''), referrer: String(b.ref ?? '').slice(0, 300), utm: String(b.utm ?? ''), host: req.headers.get('host') ?? '' });
    void maybeRemind();
  } catch (e) {
    console.error('[visit]', (e as Error).message);
  }
  return done;
}
