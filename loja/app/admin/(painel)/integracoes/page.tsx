import { requireAdmin } from '@/lib/auth';
import { INTEGRATIONS, integrationState, TESTABLE, usingOwnKey } from '@/lib/integrations';
import { saveIntegration, testIntegration } from '@/app/actions/integrations';
import { Check, Input } from '@/components/admin/ui';

export const metadata = { title: 'Integrações' };

export default async function Page() {
  await requireAdmin(true);
  const state = await integrationState();
  return (
    <>
      <h1>Integrações</h1>
      <p className="alert">
        Cole aqui as chaves de API de cada serviço. Elas ficam guardadas <strong>criptografadas</strong> e nunca voltam para a tela:
        depois de salvar, você só vê o final da chave (••••1234). Campo em branco = manter a chave atual.
      </p>
      {!usingOwnKey() && (
        <p className="alert alert-err">
          Falta definir <code>SECRETS_KEY</code> nas variáveis de ambiente do servidor (Coolify): um texto longo e aleatório, que protege as chaves salvas.
          Enquanto isso, a proteção usa a senha do banco, e <strong>trocar essa senha invalida as chaves salvas</strong>.
        </p>
      )}
      {INTEGRATIONS.map((i) => {
        const set = i.fields.filter((f) => state[f.key].set).length;
        const testable = i.fields.some((f) => TESTABLE.includes(f.key));
        return (
          <form key={i.id} id={i.id} action={saveIntegration} className="card pad adm-block">
            <input type="hidden" name="id" value={i.id} />
            <h2>
              {i.title}{' '}
              <span className={`pill ${set === i.fields.length ? 'pill-ok' : 'pill-pendente'}`} style={{ fontSize: 12, verticalAlign: 'middle' }}>
                {set === 0 ? 'não configurado' : set === i.fields.length ? 'configurado' : `${set} de ${i.fields.length} preenchidos`}
              </span>
              {i.soon && <span className="pill" style={{ fontSize: 12, verticalAlign: 'middle', marginLeft: 6 }}>em breve</span>}
            </h2>
            <p className="muted" style={{ marginBottom: 12 }}>{i.description}</p>
            <div className="grid-2">
              {i.fields.map((f) => {
                const st = state[f.key];
                return (
                  <div key={f.key}>
                    <Input
                      name={f.key} label={f.label}
                      type={f.secret ? 'password' : 'text'} autoComplete={f.secret ? 'new-password' : 'off'} spellCheck={false}
                      defaultValue={f.secret ? '' : st.value}
                      placeholder={f.secret && st.set ? `${st.preview}  (em branco = manter)` : f.placeholder}
                      hint={f.hint}
                    />
                    {f.secret && st.set && (
                      <p style={{ marginTop: -6, marginBottom: 10 }}>
                        <small className="muted">{st.source === 'ambiente' ? 'Definida no ambiente do servidor (Coolify). Se colar uma aqui, a do painel passa a valer.' : 'Salva no painel.'}</small>
                        {st.source === 'painel' && <Check name={`clear:${f.key}`} label="Remover esta chave" />}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button className="btn btn-sm btn-red">Salvar</button>
              {testable && <button className="btn btn-sm btn-white" formAction={testIntegration}>Testar conexão</button>}
            </div>
          </form>
        );
      })}
      <p className="muted adm-block">
        Colar a chave guarda e valida o acesso, mas não liga sozinho o fluxo: webhook de pagamento, fila de e-mail, NF-e e etiquetas ainda dependem da fase de integração do código (ver <code>docs/pendencias.md</code>).
      </p>
    </>
  );
}
