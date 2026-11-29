// Chaves de API coladas no painel (Admin → Integrações).
// - Ficam no banco CRIPTOGRAFADAS (AES-256-GCM); o navegador nunca recebe o valor guardado,
//   só uma máscara (••••1234).
// - A chave de criptografia vem de SECRETS_KEY (variável de ambiente). Sem ela, usa um valor
//   derivado de DATABASE_URL: funciona, mas trocar a senha do banco invalida as chaves salvas.
// - Valor do painel vale mais que a variável de ambiente de mesmo nome (que continua como reserva).
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { cache } from 'react';
import { db } from './db';
import { getSettings } from './settings';

export type Field = {
  key: string; label: string; secret?: boolean; hint?: string; placeholder?: string;
  /** nome antigo da variável de ambiente, ainda aceito como reserva */
  envAlias?: string;
  /** grava em Configurações (texto puro) em vez do cofre */
  setting?: boolean;
};
export type Integration = { id: string; title: string; description: string; fields: Field[]; soon?: boolean; doc?: string };

export const INTEGRATIONS: Integration[] = [
  {
    id: 'mercadopago', title: 'Mercado Pago', description: 'Pagamentos: Pix e cartão (Mercado Pago). Com o Access Token salvo, o botão de pagamento simulado deixa de existir.',
    fields: [
      { key: 'MP_ACCESS_TOKEN', label: 'Access Token', secret: true, hint: 'Suas integrações → Credenciais. Produção começa com APP_USR-, teste com TEST-.', placeholder: 'APP_USR-...' },
      { key: 'MP_PUBLIC_KEY', label: 'Public Key', hint: 'Usada no formulário de cartão (Checkout Bricks).', placeholder: 'APP_USR-...' },
      { key: 'MP_WEBHOOK_SECRET', label: 'Assinatura secreta do webhook', secret: true, hint: 'Suas integrações → Webhooks. Serve para confirmar que o aviso de pagamento veio mesmo do Mercado Pago.' },
    ],
  },
  {
    id: 'resend', title: 'Resend (e-mail)', description: 'Envio dos e-mails da loja: pedido recebido, pagamento aprovado e rastreio.',
    fields: [
      { key: 'RESEND_API_KEY', label: 'API Key', secret: true, envAlias: 'EMAIL_API_KEY', hint: 'resend.com → API Keys. Começa com re_.', placeholder: 're_...' },
      { key: 'emailFrom', label: 'Remetente', setting: true, hint: 'O domínio precisa estar verificado no Resend. Ex.: Doce Hype <pedidos@docehype.com.br>', placeholder: 'Doce Hype <pedidos@docehype.com.br>' },
    ],
  },
  {
    id: 'bling', title: 'Bling (nota fiscal)', description: 'Emissão de NF-e e estoque. Cole o Client ID e o Client Secret do aplicativo criado no Bling, salve, e clique em “Conectar ao Bling” para autorizar a conta.',
    fields: [
      { key: 'BLING_CLIENT_ID', label: 'Client ID', secret: true },
      { key: 'BLING_CLIENT_SECRET', label: 'Client Secret', secret: true },
      { key: 'blingOrigem', label: 'Origem fiscal dos produtos (0 a 8)', setting: true, placeholder: 'ex.: 2', hint: '0 = nacional · 1 = estrangeira, importação direta · 2 = estrangeira, comprada no mercado interno (comum em quem revende importados). Só usada ao enviar produtos ao Bling. Confirme com o contador.' },
      { key: 'blingAuto', label: 'Enviar pedidos pagos ao Bling sozinho (1 = sim, 0 = não)', setting: true, placeholder: '0', hint: 'Deixe 0 enquanto testa: aí você envia cada pedido pelo botão na tela do pedido. Com 1, todo pedido pago vai sozinho para o Bling.' },
    ],
  },
  {
    id: 'frete', title: 'Frete (Melhor Envio / Frenet)', description: 'Cotação de frete e etiquetas. Preencha só o serviço que for usar.',
    fields: [
      { key: 'MELHOR_ENVIO_TOKEN', label: 'Melhor Envio: token', secret: true, envAlias: 'SHIPPING_API_TOKEN', hint: 'Melhor Envio → Configurações → Tokens.' },
      { key: 'FRENET_TOKEN', label: 'Frenet: token', secret: true },
    ],
  },
  {
    id: 'instagram', title: 'Instagram (publicações automáticas)', description: 'Com o token, as últimas publicações aparecem sozinhas na home. Exige conta profissional; o token expira e precisa ser renovado.',
    fields: [{ key: 'INSTAGRAM_ACCESS_TOKEN', label: 'Access Token', secret: true }],
  },
  {
    id: 'redis', title: 'Redis (fila e cache)', description: 'Reservado: hoje a fila usa o próprio banco.', soon: true,
    fields: [{ key: 'REDIS_URL', label: 'URL de conexão', secret: true, placeholder: 'redis://...' }],
  },
];

export const ALL_FIELDS = INTEGRATIONS.flatMap((i) => i.fields);
export const fieldByKey = (key: string) => ALL_FIELDS.find((f) => f.key === key);

// ---------- criptografia ----------
const PREFIX = 'secret:';
export const usingOwnKey = () => !!process.env.SECRETS_KEY;
const masterKey = () => createHash('sha256').update(process.env.SECRETS_KEY || `dh-fallback:${process.env.DATABASE_URL ?? ''}`).digest();

export function sealSecret(plain: string) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', masterKey(), iv);
  const body = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), body.toString('base64')].join('.');
}
/** Vazio se estiver corrompido ou foi criptografado com outra chave. */
export function openSecret(blob: string) {
  try {
    const [v, iv, tag, body] = blob.split('.');
    if (v !== 'v1') return '';
    const d = createDecipheriv('aes-256-gcm', masterKey(), Buffer.from(iv, 'base64'));
    d.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([d.update(Buffer.from(body, 'base64')), d.final()]).toString('utf8');
  } catch { return ''; }
}

// ---------- leitura ----------
const stored = cache(async () => {
  const rows = await db.setting.findMany({ where: { key: { startsWith: PREFIX } } });
  const out: Record<string, string> = {};
  for (const r of rows) { const v = openSecret(r.value); if (v) out[r.key.slice(PREFIX.length)] = v; }
  return out;
});

/** Valor de uma chave: painel primeiro, depois variável de ambiente. Vazio se não houver. */
export async function getSecret(name: string): Promise<string> {
  const f = fieldByKey(name);
  if (f?.setting) return (await getSettings())[name as 'emailFrom'] ?? '';
  return (await stored())[name] || process.env[name] || (f?.envAlias ? process.env[f.envAlias] : '') || '';
}

const mask = (v: string) => (v.length > 10 ? `••••${v.slice(-4)}` : '••••');
export type FieldState = { set: boolean; source: 'painel' | 'ambiente' | null; preview: string; value: string };

/** Estado de cada campo para a tela. O valor só vai junto nos campos que não são segredo. */
export async function integrationState(): Promise<Record<string, FieldState>> {
  const [saved, settings] = await Promise.all([stored(), getSettings()]);
  const out: Record<string, FieldState> = {};
  for (const f of ALL_FIELDS) {
    const fromPanel = f.setting ? (settings[f.key as 'emailFrom'] ?? '') : saved[f.key] ?? '';
    const fromEnv = f.setting ? '' : process.env[f.key] || (f.envAlias ? process.env[f.envAlias] : '') || '';
    const v = fromPanel || fromEnv;
    out[f.key] = { set: !!v, source: fromPanel ? 'painel' : fromEnv ? 'ambiente' : null, preview: v ? (f.secret ? mask(v) : v) : '', value: f.secret ? '' : v };
  }
  return out;
}

// ---------- escrita ----------
export class IntegrationError extends Error {}

export async function saveField(name: string, raw: string) {
  const f = fieldByKey(name);
  if (!f) throw new IntegrationError('Campo desconhecido.');
  const v = raw.trim();
  // Chaves podem ser longas (o token do Melhor Envio é um JWT com mais de 1.000 caracteres).
  if (v.length > (f.setting ? 600 : 4096)) throw new IntegrationError(`${f.label}: valor longo demais.`);
  if (f.setting) {
    await db.setting.upsert({ where: { key: name }, create: { key: name, value: v }, update: { value: v } });
    return;
  }
  if (/\s/.test(v)) throw new IntegrationError(`${f.label}: a chave não pode ter espaços ou quebras de linha. Cole de novo, sem sobras.`);
  const value = sealSecret(v);
  await db.setting.upsert({ where: { key: PREFIX + name }, create: { key: PREFIX + name, value }, update: { value } });
}

export async function clearField(name: string) {
  const f = fieldByKey(name);
  if (!f) throw new IntegrationError('Campo desconhecido.');
  if (f.setting) { await db.setting.deleteMany({ where: { key: name } }); return; }
  await db.setting.deleteMany({ where: { key: PREFIX + name } });
}

// ---------- teste de conexão ----------
export type TestResult = { ok: boolean; message: string };
const call = (url: string, headers: Record<string, string>) => fetch(url, { headers: { Accept: 'application/json', ...headers }, signal: AbortSignal.timeout(8000), cache: 'no-store' });

/** Consulta o serviço com a chave informada. A mensagem nunca repete a chave. */
export async function testField(name: string, value: string): Promise<TestResult> {
  try {
    if (name === 'MP_ACCESS_TOKEN') {
      // A Public Key tem formato de UUID (com traços). Colar ela aqui é o engano mais comum.
      if (/^(APP_USR|TEST)-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
        return { ok: false, message: 'Mercado Pago: este valor parece a Public Key (formato com traços). Neste campo vai o Access Token, a outra credencial, mais longa e com números no final.' };
      }
      // /v1/payment_methods responde para qualquer Access Token de aplicativo de pagamentos.
      const r = await call('https://api.mercadopago.com/v1/payment_methods', { Authorization: `Bearer ${value}` });
      if (!r.ok) {
        const body = (await r.json().catch(() => ({}))) as { message?: string; blocked_by?: string; code?: string };
        if (r.status === 401) return { ok: false, message: 'Mercado Pago: token recusado (401). Confira se copiou o Access Token completo, sem espaços.' };
        if (r.status === 403) {
          const policy = body.blocked_by === 'PolicyAgent' || String(body.code ?? '').startsWith('PA_');
          return { ok: false, message: policy
            ? 'Mercado Pago bloqueou este acesso (403, PolicyAgent). Confira: 1) é o Access Token, não a Public Key; 2) é de um aplicativo criado para Pagamentos online (Checkout Pro); 3) se for de produção, as credenciais de produção precisam estar ativadas no painel (Credenciais de produção, informando o ramo e o site da loja); 4) para testar agora, use as Credenciais de teste (começam com TEST-).'
            : `Mercado Pago recusou o acesso (403${body.message ? `: ${body.message}` : ''}).` };
        }
        return { ok: false, message: `Mercado Pago respondeu ${r.status}.` };
      }
      // O nome da conta é um extra: se essa consulta falhar, a conexão continua válida.
      let who = '';
      try {
        const me = await call('https://api.mercadopago.com/users/me', { Authorization: `Bearer ${value}` });
        if (me.ok) { const u = (await me.json()) as { nickname?: string; email?: string; site_id?: string }; who = `: conta ${u.nickname || u.email || 'sem nome'}${u.site_id ? ` (${u.site_id})` : ''}`; }
      } catch { /* sem nome */ }
      return { ok: true, message: `Mercado Pago conectado${who}${/^TEST-/i.test(value) ? '. Atenção: são credenciais de TESTE' : ''}.` };
    }
    if (name === 'RESEND_API_KEY') {
      const r = await call('https://api.resend.com/domains', { Authorization: `Bearer ${value}` });
      if (r.status === 400 || r.status === 401 || r.status === 403) {
        const body = (await r.json().catch(() => ({}))) as { name?: string };
        if (body.name === 'restricted_api_key') return { ok: true, message: 'Resend: chave válida (restrita a envio de e-mails).' };
        return { ok: false, message: 'Resend: chave recusada. Confira se copiou a API Key completa (começa com re_).' };
      }
      if (!r.ok) return { ok: false, message: `Resend respondeu ${r.status}.` };
      const d = (await r.json()) as { data?: { status?: string }[] };
      const list = d.data ?? [];
      const verified = list.filter((x) => x.status === 'verified').length;
      return { ok: true, message: `Resend conectado: ${list.length} domínio(s), ${verified} verificado(s).${verified ? '' : ' Verifique o domínio do remetente no painel do Resend.'}` };
    }
    if (name === 'MELHOR_ENVIO_TOKEN') {
      const ua = `Doce Hype Loja (${(await getSettings()).email || 'contato@docehype.com.br'})`;
      for (const [host, label] of [['melhorenvio.com.br', 'produção'], ['sandbox.melhorenvio.com.br', 'sandbox']] as const) {
        const r = await call(`https://${host}/api/v2/me`, { Authorization: `Bearer ${value}`, 'User-Agent': ua });
        if (r.ok) {
          const u = (await r.json()) as { firstname?: string; email?: string };
          const who = `Melhor Envio conectado (${label}): ${u.firstname || u.email || 'conta sem nome'}.`;
          // Faz um cálculo de verdade (para o CEP de teste 01310-100) para provar que o frete vai funcionar na loja.
          if (!(await getSettings()).originCep.replace(/\D/g, '').match(/^\d{8}$/)) return { ok: false, message: `${who} Mas falta o CEP de origem em Admin → Configurações: sem ele o frete real não calcula.` };
          try {
            const { calculate, resetMelhorEnvioCache } = await import('./melhor-envio');
            resetMelhorEnvioCache();
            const list = await calculate('01310100', { weightGrams: 300, heightCm: 10, widthCm: 15, lengthCm: 20 }, 5000);
            if (!list.length) return { ok: false, message: `${who} Mas o cálculo de teste não devolveu nenhum serviço. Confira o CEP de origem e se há transportadoras ativas na conta.` };
            return { ok: true, message: `${who} Frete real funcionando: ${list.slice(0, 3).map((o) => `${o.name} R$ ${(o.price / 100).toFixed(2).replace('.', ',')}`).join(', ')} (exemplo para o CEP 01310-100).` };
          } catch (e) {
            return { ok: false, message: `${who} Mas o cálculo de frete falhou: ${(e as Error).message}` };
          }
        }
      }
      return { ok: false, message: 'Melhor Envio: token recusado em produção e no sandbox.' };
    }
    if (name === 'INSTAGRAM_ACCESS_TOKEN') {
      const r = await call(`https://graph.instagram.com/me?fields=id,username&access_token=${encodeURIComponent(value)}`, {});
      if (!r.ok) return { ok: false, message: 'Instagram: token recusado ou expirado. Gere um novo no painel do Meta.' };
      const u = (await r.json()) as { username?: string };
      return { ok: true, message: `Instagram conectado: @${u.username ?? 'conta'}.` };
    }
    return { ok: false, message: 'Este campo não tem teste automático.' };
  } catch {
    return { ok: false, message: 'Não foi possível falar com o serviço agora (sem resposta em 8 segundos). Tente de novo.' };
  }
}

/** Campos que têm teste automático, na ordem em que aparecem. */
export const TESTABLE = ['MP_ACCESS_TOKEN', 'RESEND_API_KEY', 'MELHOR_ENVIO_TOKEN', 'INSTAGRAM_ACCESS_TOKEN'];
