import { requireAdmin } from '@/lib/auth';
import { openSecret } from '@/lib/integrations';
import { getSettings } from '@/lib/settings';
import { otpauthUrl } from '@/lib/totp';
import { disableTotp, enableTotp, startTotp } from '@/app/actions/security';

export const metadata = { title: 'Segurança da conta' };

export default async function Page() {
  const me = await requireAdmin();
  const s = await getSettings();
  const pending = !me.totpEnabled && me.totpSecret ? openSecret(me.totpSecret) : '';
  const grouped = pending.replace(/(.{4})/g, '$1 ').trim();
  return (
    <>
      <h1>Segurança da minha conta</h1>
      <p className="alert">
        A <strong>verificação em duas etapas (2FA)</strong> pede, além da senha, um código de 6 dígitos que muda a cada 30 segundos no seu celular.
        Mesmo que alguém descubra a sua senha, não consegue entrar no painel.
      </p>

      <section className="card pad adm-block">
        <h2>Verificação em duas etapas {me.totpEnabled ? <span className="pill pill-ok">ativada</span> : <span className="pill pill-pendente">desativada</span>}</h2>

        {me.totpEnabled && (
          <form action={disableTotp} style={{ marginTop: 12 }}>
            <p className="muted" style={{ marginBottom: 10 }}>Para desativar, confirme a senha e o código atual do aplicativo.</p>
            <div className="grid-2">
              <div className="field"><label htmlFor="pw">Senha</label><input id="pw" name="password" type="password" required autoComplete="current-password" /></div>
              <div className="field"><label htmlFor="cd">Código de 6 dígitos</label><input id="cd" name="code" inputMode="numeric" pattern="[0-9 ]{6,7}" maxLength={7} required autoComplete="one-time-code" /></div>
            </div>
            <button className="btn btn-sm btn-white">Desativar 2FA</button>
          </form>
        )}

        {!me.totpEnabled && !pending && (
          <form action={startTotp} style={{ marginTop: 12 }}>
            <p className="muted" style={{ marginBottom: 10 }}>Você vai precisar de um aplicativo autenticador no celular (Google Authenticator, Microsoft Authenticator, Authy ou 1Password).</p>
            <button className="btn btn-red">Ativar verificação em duas etapas</button>
          </form>
        )}

        {pending && (
          <div style={{ marginTop: 12 }}>
            <ol style={{ paddingLeft: 20, display: 'grid', gap: 8, marginBottom: 14 }}>
              <li>No aplicativo autenticador, escolha <strong>adicionar conta</strong> e depois <strong>inserir chave de configuração</strong>.</li>
              <li>Nome da conta: <strong>{s.storeName} ({me.email})</strong>. Tipo: <strong>baseado em tempo</strong>.</li>
              <li>Chave: <code style={{ fontSize: '1.15rem', fontWeight: 800, letterSpacing: 1, wordBreak: 'break-all' }}>{grouped}</code></li>
              <li>Digite abaixo o código de 6 dígitos que o aplicativo mostrar.</li>
            </ol>
            <p className="muted" style={{ marginBottom: 12 }}>No celular, dá para tocar neste atalho para abrir o aplicativo já configurado: <a href={otpauthUrl(me.email, pending, s.storeName)}>abrir no autenticador</a>.</p>
            <form action={enableTotp}>
              <div className="field" style={{ maxWidth: 260 }}><label htmlFor="cd2">Código de 6 dígitos</label><input id="cd2" name="code" inputMode="numeric" pattern="[0-9 ]{6,7}" maxLength={7} required autoComplete="one-time-code" /></div>
              <button className="btn btn-red">Confirmar e ativar</button>
            </form>
            <form action={startTotp} style={{ marginTop: 10 }}><button className="linkbtn">Gerar outra chave</button></form>
          </div>
        )}
      </section>
      <p className="muted adm-block">Perdeu o celular? Peça a um administrador para desativar o seu 2FA em Usuários.</p>
    </>
  );
}
