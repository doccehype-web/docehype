// Fila persistida no banco. Em produção os mesmos "types" podem ir para Redis/BullMQ.
// Enquanto Bling e e-mail não estão configurados, os jobs ficam "aguardando_integracao"
// (nada é perdido nem marcado como enviado).
import { db } from './db';

export async function enqueue(type: 'nfe' | 'email', payload: object) {
  return db.job.create({ data: { type, payload: JSON.stringify(payload), status: 'aguardando_integracao' } });
}
/** Clientes sem e-mail (venda pelo WhatsApp) não geram e-mail na fila. */
export const queueEmail = async (to: string | null, subject: string, orderCode: string) => (to ? enqueue('email', { to, subject, orderCode }) : null);
