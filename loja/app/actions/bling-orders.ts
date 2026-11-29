'use server';
// Botões do pedido ligados ao Bling. Só equipe logada; enviar a NF-e à SEFAZ só administrador.
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { audit } from '@/lib/audit';
import { pushProductsToBling } from '@/lib/bling-products';
import { generateNfe, sendNfe, sendOrderToBling, syncOrder, syncPending } from '@/lib/bling-sync';

function back(path: string, msg: string, ok: boolean): never {
  revalidatePath('/', 'layout');
  redirect(`${path}?${ok ? 'ok' : 'erro'}=${encodeURIComponent(msg)}`);
}
const orderId = (f: FormData) => Math.max(0, Math.floor(Number(f.get('id')) || 0));

export async function blingSendOrder(f: FormData) {
  const me = await requireAdmin();
  const id = orderId(f);
  const r = await sendOrderToBling(id);
  if (r.ok) await audit(me, 'bling_pedido', `pedido #${id}`);
  back(`/admin/pedidos/${id}`, r.message, r.ok);
}
export async function blingGenerateNfe(f: FormData) {
  const me = await requireAdmin();
  const id = orderId(f);
  const r = await generateNfe(id);
  if (r.ok) await audit(me, 'bling_nfe', `NF-e gerada (rascunho) do pedido #${id}`);
  back(`/admin/pedidos/${id}`, r.message, r.ok);
}
export async function blingSendNfe(f: FormData) {
  const me = await requireAdmin(true);
  const id = orderId(f);
  const r = await sendNfe(id);
  if (r.ok) await audit(me, 'bling_nfe', `NF-e enviada à SEFAZ, pedido #${id}`);
  back(`/admin/pedidos/${id}`, r.message, r.ok);
}
export async function blingSyncOrder(f: FormData) {
  await requireAdmin();
  const id = orderId(f);
  const r = await syncOrder(id);
  back(`/admin/pedidos/${id}`, r.message, r.ok);
}
export async function blingSyncAll() {
  await requireAdmin();
  const r = await syncPending();
  back('/admin/fiscal', `Bling: ${r.sent} pedido(s) enviado(s), ${r.synced} atualizado(s)${r.failed ? `, ${r.failed} com problema (veja a coluna de erro)` : ''}.`, r.failed === 0);
}

export async function blingPushProducts() {
  const me = await requireAdmin(true);
  const r = await pushProductsToBling();
  if (r.created) await audit(me, 'bling_produtos', `${r.created} produto(s) criado(s) no Bling`);
  back('/admin/fiscal', r.message, r.ok);
}
