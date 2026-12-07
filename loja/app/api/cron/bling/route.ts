// Rodada de sincronização com o Bling para ser chamada por agendamento (Coolify → Scheduled Tasks, a cada 15 min).
// Só responde com o segredo CRON_SECRET no cabeçalho Authorization: Bearer <segredo>.
import { timingSafeEqual } from 'node:crypto';
import { syncPending } from '@/lib/bling-sync';
import { maybeRemind } from '@/lib/carts';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET ?? '';
  const given = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (secret.length < 16 || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret))) return new Response('Não autorizado', { status: 401 });
  await maybeRemind(); // lembretes de carrinho abandonado (só se o envio automático estiver ligado)
  return Response.json(await syncPending());
}
