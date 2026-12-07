'use server';
import { redirect } from 'next/navigation';
import { clientIp, rateLimit } from '@/lib/auth';
import { db } from '@/lib/db';
import { validToken } from '@/lib/carts';

/** Descadastro dos lembretes, a partir do link do próprio e-mail. */
export async function stopReminders(f: FormData) {
  const token = String(f.get('t') ?? '');
  if (validToken(token) && (await rateLimit(`cartstop:${await clientIp()}`, 20, 600))) {
    const c = await db.savedCart.findUnique({ where: { token } });
    if (c) await db.savedCart.updateMany({ where: c.email ? { email: c.email } : { id: c.id }, data: { optOut: true } });
  }
  redirect('/carrinho/parar?ok=1');
}
