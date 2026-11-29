// Fila persistida no banco. Em produção os mesmos "types" podem ir para Redis/BullMQ.
// Enquanto Bling e e-mail não estão configurados, os jobs ficam "aguardando_integracao"
// (nada é perdido nem marcado como enviado).
import { db } from './db';

export async function enqueue(type: 'nfe' | 'email', payload: object) {
  return db.job.create({ data: { type, payload: JSON.stringify(payload), status: 'aguardando_integracao' } });
}
/** Clientes sem e-mail (venda pelo WhatsApp) não geram e-mail na fila. */
export async function queueEmail(to: string | null, subject: string, orderCode: string) {
  if (!to) return null;
  const job = await enqueue('email', { to, subject, orderCode });
  // Tenta enviar na hora, sem travar quem chamou. Se falhar ou não houver chave, o job fica para o reenvio automático.
  void import('./order-email').then((m) => m.deliverEmailJob(job.id)).catch((e) => console.error('[email]', e));
  return job;
}
