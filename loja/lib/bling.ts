// Conexão com o Bling (API v3, OAuth 2.0).
// Fluxo: Admin → Integrações → "Conectar ao Bling" → autoriza no Bling → volta em /api/bling/callback com um
// código → trocamos por access_token (vale ~6 h) + refresh_token. Os tokens ficam criptografados no banco
// (mesmo cofre das outras chaves) e o access_token é renovado sozinho antes de vencer.
// O Bling troca o refresh_token a cada renovação, por isso só uma renovação roda por vez.
import { db } from './db';
import { getSecret, openSecret, sealSecret } from './integrations';

// BLING_API_URL / BLING_OAUTH_URL existem só para testar com um servidor falso.
const API = process.env.BLING_API_URL || 'https://api.bling.com.br/Api/v3';
const OAUTH = process.env.BLING_OAUTH_URL || 'https://www.bling.com.br/Api/v3/oauth';
const KEY = 'secret:BLING_TOKENS';

export type BlingTokens = { access: string; refresh: string; expiresAt: number; scope: string; connectedAt: number };

export async function readTokens(): Promise<BlingTokens | null> {
  const row = await db.setting.findUnique({ where: { key: KEY } });
  if (!row) return null;
  try { return JSON.parse(openSecret(row.value)) as BlingTokens; } catch { return null; }
}
async function writeTokens(t: BlingTokens) {
  const value = sealSecret(JSON.stringify(t));
  await db.setting.upsert({ where: { key: KEY }, create: { key: KEY, value }, update: { value } });
}
export async function clearTokens() { await db.setting.deleteMany({ where: { key: KEY } }); }

export const authorizeUrl = (clientId: string, state: string) =>
  `${OAUTH}/authorize?${new URLSearchParams({ response_type: 'code', client_id: clientId, state }).toString()}`;

type TokenResponse = { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; error?: string; error_description?: string };

async function tokenCall(body: Record<string, string>): Promise<TokenResponse> {
  const [id, secret] = await Promise.all([getSecret('BLING_CLIENT_ID'), getSecret('BLING_CLIENT_SECRET')]);
  if (!id || !secret) throw new Error('Preencha o Client ID e o Client Secret do Bling em Integrações.');
  const r = await fetch(`${OAUTH}/token`, {
    method: 'POST', signal: AbortSignal.timeout(10000), cache: 'no-store',
    headers: { Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded', Accept: '1.0' },
    body: new URLSearchParams(body).toString(),
  });
  const j = (await r.json().catch(() => ({}))) as TokenResponse;
  if (!r.ok || !j.access_token || !j.refresh_token) throw new Error(j.error_description || j.error || `O Bling recusou a autorização (${r.status}).`);
  return j;
}

const toTokens = (j: TokenResponse, connectedAt = Date.now()): BlingTokens => ({
  access: j.access_token!, refresh: j.refresh_token!, expiresAt: Date.now() + (j.expires_in ?? 21600) * 1000, scope: j.scope ?? '', connectedAt,
});

/** Troca o código recebido no retorno do Bling pelos tokens e guarda. */
export async function connectWithCode(code: string) {
  await writeTokens(toTokens(await tokenCall({ grant_type: 'authorization_code', code })));
}

let refreshing: Promise<string | null> | null = null;
/** Token válido (renova se faltar menos de 5 min). null = não conectado ou conexão expirada. */
export async function accessToken(): Promise<string | null> {
  const t = await readTokens();
  if (!t) return null;
  if (t.expiresAt - Date.now() > 5 * 60_000) return t.access;
  refreshing ??= (async () => {
    try {
      const next = toTokens(await tokenCall({ grant_type: 'refresh_token', refresh_token: t.refresh }), t.connectedAt);
      await writeTokens(next);
      return next.access;
    } catch (e) {
      console.error('[bling] não consegui renovar o token:', (e as Error).message);
      return null;
    } finally { refreshing = null; }
  })();
  return refreshing;
}

/** Chamada à API do Bling já autenticada. */
export async function blingFetch(path: string, init: RequestInit = {}) {
  const token = await accessToken();
  if (!token) throw new Error('O Bling não está conectado. Conecte em Admin → Integrações.');
  return fetch(`${API}${path}`, { ...init, signal: init.signal ?? AbortSignal.timeout(15000), cache: 'no-store', headers: { Accept: 'application/json', ...init.headers, Authorization: `Bearer ${token}` } });
}

export async function blingStatus() {
  const t = await readTokens();
  return t ? { connected: true as const, since: new Date(t.connectedAt), scopes: t.scope.split(/\s+/).filter(Boolean).length } : { connected: false as const };
}

/** Nome do escopo (permissão do aplicativo no Bling) de cada área da API. */
export function scopeName(path: string) {
  if (path.startsWith('/contatos')) return 'Contatos';
  if (path.startsWith('/produtos')) return 'Produtos';
  if (path.startsWith('/pedidos/vendas')) return 'Pedidos de Venda';
  if (path.startsWith('/nfe')) return 'Notas Fiscais';
  return 'o recurso usado';
}
/** Mensagem para "o aplicativo não tem essa permissão": diz qual escopo marcar e o que fazer depois. */
export const missingScopeMessage = (names: string[], write = false) =>
  write
    ? `Bling: o aplicativo consegue ler, mas não tem permissão para CRIAR/EDITAR em ${names.join(' e ')}. No portal de desenvolvedores do Bling, abra o aplicativo, procure por "${names.join('" e "')}" e marque também a opção "Gerenciar" (inserir e editar), salve e depois clique em "Reconectar ao Bling" aqui.`
    : `Bling: o aplicativo não tem permissão para ler ${names.join(' e ')}. No portal de desenvolvedores do Bling, abra o aplicativo, adicione o escopo "${names.join('" e "')}", salve e depois clique em "Reconectar ao Bling" aqui.`;

const CHECKS: [string, string][] = [['Produtos', '/produtos?limite=1'], ['Contatos', '/contatos?limite=1'], ['Pedidos de Venda', '/pedidos/vendas?limite=1'], ['Notas Fiscais', '/nfe?limite=1']];

export async function testBling(): Promise<{ ok: boolean; message: string }> {
  try {
    if (!(await readTokens())) return { ok: false, message: 'Bling: ainda não conectado. Clique em "Conectar ao Bling".' };
    // Testa cada área que a loja usa; o Bling responde 403 quando o escopo não foi marcado no aplicativo.
    const missing: string[] = [];
    for (const [name, path] of CHECKS) {
      const r = await blingFetch(path);
      if (r.status === 401 || r.status === 403) { missing.push(name); continue; }
      if (!r.ok) return { ok: false, message: `Bling respondeu ${r.status} em ${name}.` };
    }
    if (missing.length) return { ok: false, message: missingScopeMessage(missing) };
    return { ok: true, message: 'Bling conectado, com permissão para Produtos, Contatos, Pedidos de Venda e Notas Fiscais.' };
  } catch (e) {
    return { ok: false, message: (e as Error).message || 'Não foi possível falar com o Bling agora.' };
  }
}

/** Endereço público para redirecionar: atrás do proxy, req.url traz o endereço interno (0.0.0.0:3000). */
export function publicUrl(path: string, req: Request): URL {
  return new URL(path, process.env.SITE_URL || req.url);
}
