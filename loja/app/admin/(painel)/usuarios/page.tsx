import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { saveUser } from '@/app/actions/admin';
import { resetUserTotp } from '@/app/actions/security';
import { Check, Input } from '@/components/admin/ui';

export const metadata = { title: 'Usuários' };

type U = { id: number; name: string; email: string; role: string; active: boolean; totpEnabled?: boolean };

function UserForm({ u }: { u?: U }) {
  const form = `u${u?.id ?? 0}`;
  return (
    <form id={form} action={saveUser}>
      <input type="hidden" name="id" value={u?.id ?? 0} />
      <div className="grid-2">
        <Input form={form} name="name" label="Nome" defaultValue={u?.name} required />
        <Input form={form} name="email" label="E-mail" type="email" defaultValue={u?.email} required />
        <Input form={form} name="password" label={u ? 'Nova senha (deixe vazio para manter)' : 'Senha (mín. 10)'} type="password" autoComplete="new-password" />
        <div className="field"><label htmlFor={`${form}-role`}>Nível de acesso</label><select id={`${form}-role`} name="role" defaultValue={u?.role ?? 'operacional'}><option value="operacional">Operacional</option><option value="admin">Administrador</option></select></div>
      </div>
      <Check name="active" label="Acesso ativo" defaultChecked={u?.active ?? true} />
      <button className="btn btn-sm">Salvar usuário</button>
    </form>
  );
}

export default async function Page() {
  await requireAdmin(true);
  const users = await db.adminUser.findMany({ orderBy: { id: 'asc' }, select: { id: true, name: true, email: true, role: true, active: true, totpEnabled: true } });
  return (
    <>
      <h1>Usuários e permissões</h1>
      <p className="alert"><strong>Operacional</strong> cuida de pedidos, produtos, estoque, clientes, fiscal, conteúdo, blog e atendimento. Cupons, frete, financeiro, usuários e configurações são só do <strong>Administrador</strong>.</p>
      <div className="card pad"><details className="edit"><summary>+ Novo usuário</summary><UserForm /></details></div>
      {users.map((u) => <div className="card pad" key={u.id}><details className="edit"><summary>{u.name} · {u.email} <span className="pill">{u.role}</span> {!u.active && <span className="pill pill-erro">inativo</span>} {u.totpEnabled && <span className="pill pill-ok">2FA</span>}</summary><UserForm u={u} />{u.totpEnabled && <form action={resetUserTotp} style={{ marginTop: 10 }}><input type="hidden" name="id" value={u.id} /><button className="btn btn-sm btn-white">Desativar o 2FA deste usuário (perdeu o celular)</button></form>}</details></div>)}
    </>
  );
}
