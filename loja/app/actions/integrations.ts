'use server';
// Chaves de API do painel. Só administrador (não o perfil operacional).
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { audit } from '@/lib/audit';
import { clearTokens, testBling } from '@/lib/bling';
import { clearField, getSecret, IntegrationError, INTEGRATIONS, saveField, TESTABLE, testField } from '@/lib/integrations';

function back(id: string, msg: string, type: 'ok' | 'erro' = 'ok'): never {
  revalidatePath('/', 'layout');
  redirect(`/admin/integracoes?${type}=${encodeURIComponent(msg)}#${id}`);
}
const find = (f: FormData) => INTEGRATIONS.find((i) => i.id === String(f.get('id') ?? ''));

export async function saveIntegration(f: FormData) {
  const me = await requireAdmin(true);
  const integ = find(f);
  if (!integ) back('', 'Integração desconhecida.', 'erro');
  const changed: string[] = [];
  try {
    for (const field of integ!.fields) {
      if (f.get(`clear:${field.key}`)) { await clearField(field.key); changed.push(`${field.label} (removida)`); continue; }
      const value = String(f.get(field.key) ?? '');
      // Em branco = manter o que já está salvo. (Exceção: campos de texto comum, que mostram o valor atual.)
      if (!value.trim() && !field.setting) continue;
      await saveField(field.key, value);
      changed.push(field.label);
    }
  } catch (e) {
    if (e instanceof IntegrationError) back(integ!.id, e.message, 'erro');
    console.error('[integracoes]', e);
    back(integ!.id, 'Não foi possível salvar. Tente de novo.', 'erro');
  }
  // Trilha: quem mexeu e em quê. Nunca o valor.
  await audit(me, 'integracao_salva', `${integ!.id}: ${changed.join(', ') || 'nada'}`);
  back(integ!.id, changed.length ? `${integ!.title}: salvo (${changed.join(', ')}).` : `${integ!.title}: nada para salvar.`);
}

/** Testa a chave digitada; se o campo estiver em branco, testa a que já está salva. */
export async function testIntegration(f: FormData) {
  await requireAdmin(true);
  const integ = find(f);
  if (!integ) back('', 'Integração desconhecida.', 'erro');
  if (integ!.id === 'bling') { const r = await testBling(); back('bling', r.message, r.ok ? 'ok' : 'erro'); }
  const results: { ok: boolean; message: string }[] = [];
  for (const field of integ!.fields.filter((x) => TESTABLE.includes(x.key))) {
    const typed = String(f.get(field.key) ?? '').trim();
    const value = typed || (await getSecret(field.key));
    if (!value) continue;
    if (/\s/.test(typed)) { results.push({ ok: false, message: `${field.label}: a chave tem espaços. Cole de novo, sem sobras.` }); continue; }
    results.push(await testField(field.key, value));
  }
  if (!results.length) back(integ!.id, 'Cole a chave (ou salve antes) para poder testar.', 'erro');
  back(integ!.id, results.map((r) => r.message).join(' '), results.every((r) => r.ok) ? 'ok' : 'erro');
}

/** Desliga a conexão com o Bling (apaga os tokens). As chaves do aplicativo continuam salvas. */
export async function disconnectBling() {
  const me = await requireAdmin(true);
  await clearTokens();
  await audit(me, 'integracao_salva', 'bling: conexão removida');
  back('bling', 'Bling desconectado. Para voltar a usar, clique em "Conectar ao Bling".');
}

