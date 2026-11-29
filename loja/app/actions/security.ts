'use server';
// Segurança da conta do painel: verificação em duas etapas (2FA). Cada pessoa cuida do próprio 2FA;
// só um administrador consegue desativar o 2FA de outra pessoa (quem perdeu o celular).
import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { checkPassword } from '@/lib/password.mjs';
import { clientIp, rateLimit, requireAdmin } from '@/lib/auth';
import { audit } from '@/lib/audit';
import { openSecret, sealSecret } from '@/lib/integrations';
import { newTotpSecret, verifyTotp } from '@/lib/totp';

const back = (msg: string, type: 'ok' | 'erro' = 'ok'): never => redirect(`/admin/seguranca?${type}=${encodeURIComponent(msg)}`);
const code = (f: FormData) => String(f.get('code') ?? '').replace(/\s/g, '');

/** Gera uma chave nova (ainda não vale até confirmar com um código). */
export async function startTotp() {
  const me = await requireAdmin();
  if (me.totpEnabled) back('O 2FA já está ativo. Desative antes de gerar outra chave.', 'erro');
  await db.adminUser.update({ where: { id: me.id }, data: { totpSecret: sealSecret(newTotpSecret()), totpEnabled: false, totpLastStep: null } });
  back('Chave gerada. Cadastre no aplicativo e confirme com o código de 6 dígitos.');
}

export async function enableTotp(f: FormData) {
  const me = await requireAdmin();
  if (!(await rateLimit(`totp:${me.id}`, 10, 900)) || !(await rateLimit(`totpip:${await clientIp()}`, 20, 900))) back('Muitas tentativas. Aguarde alguns minutos.', 'erro');
  if (me.totpEnabled || !me.totpSecret) back('Gere uma chave primeiro.', 'erro');
  const step = verifyTotp(openSecret(me.totpSecret!), code(f), null);
  if (step == null) back('Código incorreto. Confira o aplicativo (o código muda a cada 30 segundos) e o horário do celular.', 'erro');
  await db.adminUser.update({ where: { id: me.id }, data: { totpEnabled: true, totpLastStep: step } });
  await audit(me, '2fa_ativado');
  back('Pronto! A partir de agora o login pede o código do aplicativo.');
}

/** Desativar exige senha E um código atual: quem só roubou a sessão não consegue tirar a proteção. */
export async function disableTotp(f: FormData) {
  const me = await requireAdmin();
  if (!(await rateLimit(`totp:${me.id}`, 10, 900))) back('Muitas tentativas. Aguarde alguns minutos.', 'erro');
  if (!me.totpEnabled || !me.totpSecret) back('O 2FA já está desativado.', 'erro');
  if (!checkPassword(String(f.get('password') ?? ''), me.passwordHash)) back('Senha incorreta.', 'erro');
  if (verifyTotp(openSecret(me.totpSecret!), code(f), me.totpLastStep) == null) back('Código incorreto ou já usado. Espere o próximo código do aplicativo.', 'erro');
  await db.adminUser.update({ where: { id: me.id }, data: { totpEnabled: false, totpSecret: null, totpLastStep: null } });
  await audit(me, '2fa_desativado');
  back('2FA desativado.');
}

/** Administrador desativa o 2FA de um colega que perdeu o celular. */
export async function resetUserTotp(f: FormData) {
  const me = await requireAdmin(true);
  const id = Number(f.get('id')) || 0;
  const u = await db.adminUser.findUnique({ where: { id } });
  if (!u) redirect('/admin/usuarios?erro=Usu%C3%A1rio+n%C3%A3o+encontrado.');
  await db.adminUser.update({ where: { id }, data: { totpEnabled: false, totpSecret: null, totpLastStep: null } });
  await db.session.deleteMany({ where: { adminId: id } });
  await audit(me, '2fa_resetado', u!.email);
  redirect(`/admin/usuarios?ok=${encodeURIComponent(`2FA de ${u!.name} desativado. Ele(a) entra só com a senha e pode ativar de novo.`)}`);
}
