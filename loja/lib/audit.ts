// Trilha de auditoria do painel: quem fez o quê e de onde. Nunca grava senhas, chaves ou códigos.
// Falha em gravar o registro nunca derruba a ação do usuário.
import { db } from './db';
import { clientIp } from './auth';

export const AUDIT_LABELS: Record<string, string> = {
  login: 'Entrou no painel', login_falhou: 'Tentativa de login recusada', login_2fa_falhou: 'Código do 2FA recusado',
  '2fa_ativado': '2FA ativado', '2fa_desativado': '2FA desativado', '2fa_resetado': '2FA de outro usuário desativado',
  usuario_salvo: 'Usuário criado/alterado', configuracoes_salvas: 'Configurações alteradas', integracao_salva: 'Integração (chaves) alterada',
  cupom_salvo: 'Cupom salvo', cupom_excluido: 'Cupom excluído', frete_salvo: 'Tarifa de frete salva', frete_excluido: 'Tarifa de frete excluída',
  categoria_salva: 'Categoria criada/alterada', categoria_excluida: 'Categoria excluída',
  cliente_criado: 'Cliente cadastrado',
  bling_pedido: 'Pedido enviado ao Bling', bling_nfe: 'NF-e gerada/enviada pelo Bling', bling_produtos: 'Produtos enviados ao Bling',
  produto_excluido: 'Produto excluído', hypebox_tamanho: 'Hype Box: tamanho salvo', hypebox_pergunta: 'Hype Box: pergunta salva',
  cinema_filme: 'Cinema: filme salvo', cinema_excluido: 'Cinema: filme excluído', cinema_textos: 'Cinema: textos alterados',
  quiz_casa: 'Quiz: casa salva', quiz_textos: 'Quiz: textos alterados',
};

export async function audit(who: { id?: number; name?: string } | null, action: string, detail = '') {
  try {
    await db.auditLog.create({ data: { adminId: who?.id ?? null, adminName: (who?.name ?? '').slice(0, 80), action, detail: detail.slice(0, 300), ip: (await clientIp()).slice(0, 60) } });
  } catch (e) {
    console.error('[auditoria]', (e as Error).message);
  }
}
