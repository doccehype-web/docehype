'use server';
// Painel: carrinhos abandonados.
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { audit } from '@/lib/audit';
import { db } from '@/lib/db';
import { sendReminder } from '@/lib/carts';

const PATH = '/admin/carrinhos';
const s = (f: FormData, k: string, max: number) => String(f.get(k) ?? '').trim().slice(0, max);
function back(msg: string, type: 'ok' | 'erro' = 'ok'): never {
  revalidatePath(PATH);
  redirect(`${PATH}?${type}=${encodeURIComponent(msg)}`);
}

export async function sendCartReminder(f: FormData) {
  const me = await requireAdmin();
  const id = Number(f.get('id')) || 0;
  const r = await sendReminder(id);
  if (!r.ok) back(r.error ?? 'Não foi possível enviar.', 'erro');
  await audit(me, 'carrinho_lembrete', `Lembrete enviado (carrinho ${id})`);
  back('Lembrete enviado.');
}

export async function sendAllReminders() {
  const me = await requireAdmin(true);
  const carts = await db.savedCart.findMany({
    where: { orderCode: '', optOut: false, emailsSent: 0, email: { not: '' }, updatedAt: { lt: new Date(Date.now() - 3600_000), gt: new Date(Date.now() - 7 * 86400_000) } },
    orderBy: { updatedAt: 'desc' }, take: 40, select: { id: true },
  });
  let sent = 0, error = '';
  for (const c of carts) {
    const r = await sendReminder(c.id);
    if (r.ok) sent++;
    else error ||= r.error ?? '';
  }
  await audit(me, 'carrinho_lembrete', `${sent} lembretes enviados em lote`);
  if (!sent && error) back(error, 'erro');
  back(sent ? `${sent} lembrete(s) enviado(s).` : 'Nenhum carrinho esperando o primeiro lembrete.');
}

export async function saveCartSettings(f: FormData) {
  const me = await requireAdmin(true);
  const hours = Math.floor(Number(s(f, 'cartHours', 4)));
  const coupon = s(f, 'cartCoupon', 30).toUpperCase().replace(/\s/g, '');
  const subject = s(f, 'cartSubject', 120), text = s(f, 'cartText', 600);
  if (!(hours >= 1 && hours <= 72)) back('O tempo de espera deve ficar entre 1 e 72 horas.', 'erro');
  if (!/^[A-Z0-9_-]*$/.test(coupon)) back('O cupom aceita só letras, números, - e _.', 'erro');
  if (coupon && !(await db.coupon.findUnique({ where: { code: coupon } }))) back('Esse cupom não existe. Crie em Cupons primeiro.', 'erro');
  if (subject.length < 3 || text.length < 5) back('Preencha o assunto e a mensagem.', 'erro');
  const values = { cartAuto: f.get('cartAuto') ? '1' : '0', cartHours: String(hours), cartCoupon: coupon, cartSubject: subject, cartText: text };
  await db.$transaction(Object.entries(values).map(([key, value]) => db.setting.upsert({ where: { key }, create: { key, value }, update: { value } })));
  await audit(me, 'carrinho_config', values.cartAuto === '1' ? `Envio automático ligado (${hours} h)` : 'Envio automático desligado');
  back('Configuração salva.');
}

export async function deleteSavedCart(f: FormData) {
  await requireAdmin(true);
  await db.savedCart.deleteMany({ where: { id: Number(f.get('id')) || 0, optOut: false } }); // quem pediu para sair continua registrado
  back('Carrinho removido.');
}
