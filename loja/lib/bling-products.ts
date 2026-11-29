// Cadastra no Bling os produtos da loja, com o mesmo SKU. Só cria o que NÃO existe lá (nunca altera produto existente).
// Dado fiscal: só envia produto que já tem NCM preenchido; a origem fiscal é uma decisão explícita do dono (Integrações).
import { db } from './db';
import { blingFetch, missingScopeMessage, scopeName } from './bling';
import { getSettings } from './settings';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const digits = (v: string) => v.replace(/\D/g, '');

/** 17049010 → 1704.90.10 (formato do Bling). */
export const fmtNcm = (v: string) => { const d = digits(v); return d.length === 8 ? `${d.slice(0, 4)}.${d.slice(4, 6)}.${d.slice(6)}` : ''; };
/** 2105600 → 21.056.00 */
export const fmtCest = (v: string) => { const d = digits(v); return d.length === 7 ? `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}` : ''; };
const validGtin = (v: string) => { const d = digits(v); return [8, 12, 13, 14].includes(d.length) ? d : ''; };

export type PushResult = { ok: boolean; message: string; created: number; existing: number; noNcm: number; noOrigin: number; failed: number };

async function call(path: string, method: 'GET' | 'POST', body?: unknown) {
  for (let i = 0; i < 3; i++) {
    const r = await blingFetch(path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 429) { await sleep(1100); continue; }
    const t = await r.text();
    let j: any = {};
    try { j = t ? JSON.parse(t) : {}; } catch { /* sem JSON */ }
    if (r.status === 401 || r.status === 403) throw new Error(missingScopeMessage([scopeName(path)], method !== 'GET'));
    if (!r.ok) {
      const fields = (j.error?.fields ?? []).map((f: { msg?: string }) => f.msg).filter(Boolean).join('; ');
      throw new Error(fields || j.error?.description || j.error?.message || `Bling respondeu ${r.status}`);
    }
    return j;
  }
  throw new Error('Bling pediu calma (muitas chamadas). Rode de novo em instantes.');
}

/** Cria no Bling até `limit` produtos que ainda não existem lá. Pode ser rodado várias vezes. */
export async function pushProductsToBling(limit = 40): Promise<PushResult> {
  const out: PushResult = { ok: true, message: '', created: 0, existing: 0, noNcm: 0, noOrigin: 0, failed: 0 };
  const defaultOrigem = (await getSettings()).blingOrigem.trim();

  const variants = await db.variant.findMany({
    where: { active: true, boxTier: null, product: { active: true } },
    include: { product: true }, orderBy: { id: 'asc' },
  });
  const errors: string[] = [];
  let done = 0;
  for (const v of variants) {
    const p = v.product;
    if (!fmtNcm(p.ncm)) { out.noNcm++; continue; }
    // Origem: a do próprio produto; se não tiver, a padrão das Integrações. Sem nenhuma das duas, não envia (decisão fiscal é sua).
    const origem = /^[0-8]$/.test(p.taxOrigin) ? p.taxOrigin : defaultOrigem;
    if (!/^[0-8]$/.test(origem)) { out.noOrigin++; continue; }
    if (done >= limit) { out.message = ' Ainda há produtos para enviar: rode de novo.'; break; }
    const codigo = v.sku || `DH${v.id}`;
    try {
      const f = await call(`/produtos?codigos[]=${encodeURIComponent(codigo)}&limite=1`, 'GET');
      if (f.data?.[0]?.id) { out.existing++; await sleep(350); continue; }
      const gtin = validGtin(v.gtin);
      const cest = fmtCest(p.cest);
      await call('/produtos', 'POST', {
        nome: (v.name === 'Único' ? p.name : `${p.name} - ${v.name}`).slice(0, 120), codigo, tipo: 'P', situacao: 'A', formato: 'S', unidade: p.unit || 'UN',
        preco: v.price / 100, pesoLiquido: p.weightGrams / 1000, pesoBruto: p.weightGrams / 1000,
        ...(gtin ? { gtin } : {}),
        dimensoes: { largura: p.widthCm, altura: p.heightCm, profundidade: p.lengthCm, unidadeMedida: 1 },
        tributacao: { origem: Number(origem), ncm: fmtNcm(p.ncm), ...(cest ? { cest } : {}) },
      });
      out.created++; done++;
      await sleep(400);
    } catch (e) {
      out.failed++; done++;
      if (errors.length < 3) errors.push(`${codigo}: ${(e as Error).message}`);
    }
  }
  out.ok = out.failed === 0;
  out.message = `${out.created} produto(s) criado(s) no Bling, ${out.existing} já existiam, ${out.noNcm} sem NCM e ${out.noOrigin} sem origem fiscal (não enviados)${out.failed ? `, ${out.failed} com erro (${errors.join(' | ')})` : ''}.${out.message}`;
  return out;
}
