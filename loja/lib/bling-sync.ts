// Pedido pago → Bling → NF-e → código de rastreio de volta para a loja.
// Segurança fiscal: a loja cria o pedido de venda e gera a NF-e como RASCUNHO; enviar a nota à SEFAZ é um clique
// separado de uma pessoa. Nada é emitido sozinho.
import { db } from './db';
import { blingFetch, missingScopeMessage, readTokens, scopeName } from './bling';
import { queueEmail } from './jobs';
import { getSettings } from './settings';

export class BlingError extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const digits = (v: string) => v.replace(/\D/g, '');

type Fail = { error?: { type?: string; message?: string; description?: string; fields?: { msg?: string; element?: string }[] } };

function explain(j: Fail, status: number, path = '', method = 'GET') {
  if (status === 401 || status === 403) return missingScopeMessage([scopeName(path)], method !== 'GET');
  const fields = (j.error?.fields ?? []).map((f) => f.msg).filter(Boolean).join('; ');
  return `Bling: ${fields || j.error?.description || j.error?.message || `respondeu ${status}`}`;
}

/** Chamada ao Bling com 1 nova tentativa se ele pedir calma (limite de 3 chamadas por segundo). */
async function api<T = any>(path: string, method: 'GET' | 'POST' | 'PUT' = 'GET', body?: unknown): Promise<T> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await blingFetch(path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 429) { await sleep(1100); continue; }
    const text = await r.text();
    let j: any = {};
    try { j = text ? JSON.parse(text) : {}; } catch { /* resposta sem JSON */ }
    if (!r.ok) throw new BlingError(explain(j, r.status, path, method));
    return j as T;
  }
  throw new BlingError('Bling: muitas chamadas seguidas. Tente de novo em instantes.');
}

export const blingConnected = async () => !!(await readTokens());
export const autoSendOn = async () => (await getSettings()).blingAuto === '1';

const orderInclude = { customer: true, items: true } as const;
type FullOrder = NonNullable<Awaited<ReturnType<typeof loadOrder>>>;
const loadOrder = (id: number) => db.order.findUnique({ where: { id }, include: orderInclude });

async function event(orderId: number, text: string) {
  await db.orderEvent.create({ data: { orderId, text } });
}

async function ensureContact(o: FullOrder): Promise<number> {
  const c = o.customer;
  const company = c.personType === 'J' && digits(c.cnpj).length === 14;
  const cpf = company ? digits(c.cnpj) : digits(c.cpf);
  if (cpf.length === 11 || cpf.length === 14) {
    const found = await api<{ data?: { id: number }[] }>(`/contatos?numeroDocumento=${cpf}&limite=1`);
    if (found.data?.[0]?.id) return found.data[0].id;
  }
  const hasAddress = digits(o.cep).length === 8;
  const created = await api<{ data: { id: number } }>('/contatos', 'POST', {
    nome: (company ? c.companyName || c.name : c.name || o.shipName).slice(0, 120), tipo: company ? 'J' : 'F', situacao: 'A',
    indicadorIe: company ? Number(c.ieIndicator) || 9 : 9,
    ...(company ? { fantasia: c.name.slice(0, 120), ...(c.ieIndicator === '1' && c.stateReg ? { ie: c.stateReg } : {}) } : {}),
    ...(cpf.length === 11 || cpf.length === 14 ? { numeroDocumento: cpf } : {}),
    ...(o.customer.email ? { email: o.customer.email } : {}),
    ...(digits(o.customer.phone) ? { celular: digits(o.customer.phone) } : {}),
    ...(hasAddress ? { endereco: { geral: { endereco: o.street, numero: o.number, complemento: o.complement, bairro: o.district, cep: digits(o.cep), municipio: o.city, uf: o.state } } } : {}),
  });
  return created.data.id;
}

const spDate = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d); // AAAA-MM-DD

/** Cria o pedido de venda no Bling (ou reaproveita, se já existir com o mesmo número da loja). */
export async function sendOrderToBling(orderId: number): Promise<{ ok: boolean; message: string }> {
  const o = await loadOrder(orderId);
  if (!o) return { ok: false, message: 'Pedido não encontrado.' };
  if (o.paymentStatus !== 'aprovado') return { ok: false, message: 'Só pedidos pagos vão para o Bling.' };
  if (o.blingOrderId) return { ok: true, message: `Pedido já está no Bling (nº ${o.blingOrderId}).` };
  if (!(await blingConnected())) return { ok: false, message: 'O Bling não está conectado. Conecte em Admin → Integrações.' };
  try {
    const doc = o.customer.personType === 'J' && digits(o.customer.cnpj).length === 14 ? digits(o.customer.cnpj) : digits(o.customer.cpf);
    // Sem documento o Bling cria um contato incompleto e a NF-e é recusada: melhor parar aqui e dizer o que fazer.
    if (doc.length !== 11 && doc.length !== 14) throw new BlingError(`O cliente "${o.customer.name}" está sem CPF. Preencha em Admin → Clientes → abrir o cliente → Editar, e envie o pedido de novo.`);
    // Já existe? (evita duplicar se uma tentativa anterior criou o pedido mas a resposta se perdeu)
    const dup = await api<{ data?: { id: number }[] }>(`/pedidos/vendas?numerosLojas[]=${encodeURIComponent(o.code)}&limite=1`);
    let blingId = dup.data?.[0]?.id;
    const missing: string[] = [];
    if (!blingId) {
      const contactId = await ensureContact(o);
      const cache = new Map<string, number | null>();
      const variants = await db.variant.findMany({ where: { id: { in: o.items.map((i) => i.variantId ?? 0) } }, select: { id: true, sku: true } });
      const skuOf = new Map(variants.map((v) => [v.id, v.sku]));
      const itens = [];
      for (const i of o.items) {
        const codigo = (i.variantId && skuOf.get(i.variantId)) || `DH${i.variantId ?? i.id}`;
        if (!cache.has(codigo)) {
          const f = await api<{ data?: { id: number }[] }>(`/produtos?codigos[]=${encodeURIComponent(codigo)}&limite=1`);
          cache.set(codigo, f.data?.[0]?.id ?? null);
        }
        const productId = cache.get(codigo);
        if (!productId && !missing.includes(codigo)) missing.push(codigo);
        itens.push({ codigo, descricao: i.name.slice(0, 120), unidade: 'UN', quantidade: i.qty, valor: i.price / 100, ...(productId ? { produto: { id: productId } } : {}) });
      }
      const hasAddress = digits(o.cep).length === 8;
      const created = await api<{ data: { id: number } }>('/pedidos/vendas', 'POST', {
        numeroLoja: o.code, data: spDate(o.paidAt ?? o.createdAt), contato: { id: contactId }, itens,
        ...(o.discount + o.pixDiscount > 0 ? { desconto: { valor: (o.discount + o.pixDiscount) / 100, unidade: 'REAL' } } : {}),
        transporte: {
          fretePorConta: 0, frete: o.shipping / 100,
          ...(o.shippingMethod ? { volumes: [{ servico: o.shippingMethod.slice(0, 60) }] } : {}),
          ...(hasAddress ? { etiqueta: { nome: o.shipName, endereco: o.street, numero: o.number, complemento: o.complement, municipio: o.city, uf: o.state, cep: digits(o.cep), bairro: o.district } } : {}),
        },
        observacoes: `Pedido ${o.code} da loja online`,
        ...(o.notes ? { observacoesInternas: o.notes.slice(0, 500) } : {}),
      });
      blingId = created.data.id;
    }
    await db.order.update({ where: { id: o.id }, data: { blingOrderId: String(blingId), nfeError: '', nfeStatus: o.nfeStatus === 'erro' || o.nfeStatus === 'aguardando_integracao' ? 'na_fila' : o.nfeStatus } });
    await db.job.updateMany({ where: { type: 'nfe', payload: JSON.stringify({ orderId: o.id }) }, data: { status: 'concluido' } });
    await event(o.id, `Pedido enviado ao Bling (nº ${blingId}).`);
    if (missing.length) await event(o.id, `Atenção: estes códigos não existem no Bling e foram como item avulso: ${missing.join(', ')}. Cadastre os produtos lá (mesmo código/SKU) antes de gerar a NF-e.`);
    return { ok: true, message: `Pedido enviado ao Bling (nº ${blingId}).${missing.length ? ` Atenção: ${missing.length} produto(s) ainda não existem no Bling (${missing.join(', ')}).` : ''}` };
  } catch (e) {
    const message = (e as Error).message;
    await db.order.update({ where: { id: o.id }, data: { nfeStatus: 'erro', nfeError: message.slice(0, 500) } });
    await db.job.updateMany({ where: { type: 'nfe', payload: JSON.stringify({ orderId: o.id }) }, data: { lastError: message.slice(0, 500), attempts: { increment: 1 } } });
    return { ok: false, message };
  }
}

const validId = (v: unknown) => /^\d+$/.test(String(v ?? ''));

/** Descobre o id da NF-e do pedido no Bling. A resposta do "gerar NF-e" nem sempre traz o id no mesmo campo:
 *  se não vier, lemos o pedido no Bling, que guarda a nota vinculada (notaFiscal.id). Salva e devolve o id válido, ou '' se não houver. */
async function resolveNfeId(o: { id: number; blingOrderId: string; blingNfeId: string }, fromResponse?: unknown): Promise<string> {
  const known = [fromResponse, o.blingNfeId].find(validId);
  let id = known !== undefined ? String(known) : '';
  if (!id && o.blingOrderId) {
    const p = (await api<{ data: { notaFiscal?: { id?: number | string } } }>(`/pedidos/vendas/${o.blingOrderId}`)).data;
    if (validId(p.notaFiscal?.id) && Number(p.notaFiscal?.id) > 0) id = String(p.notaFiscal!.id);
  }
  if (id !== o.blingNfeId) await db.order.update({ where: { id: o.id }, data: { blingNfeId: id } });
  return id;
}

/** O pedido pode ter ido ao Bling com o contato sem CPF/CNPJ, e aí a NF-e é recusada. Se o campo estiver vazio lá,
 *  completa com o documento do cadastro da loja. Um documento já preenchido no Bling nunca é trocado.
 *  O Bling não aceita o mesmo documento em dois contatos: se outro contato já o tem, o pedido passa para ele. */
async function completeContactDocument(orderId: number, blingOrderId: string) {
  const o = await loadOrder(orderId);
  if (!o) return;
  const company = o.customer.personType === 'J' && digits(o.customer.cnpj).length === 14;
  const doc = company ? digits(o.customer.cnpj) : digits(o.customer.cpf);
  if (doc.length !== 11 && doc.length !== 14) return; // sem documento na loja: o Bling responde o que falta
  const sale = (await api<{ data: Record<string, unknown> & { contato?: { id?: number } } }>(`/pedidos/vendas/${blingOrderId}`)).data;
  const contactId = sale.contato?.id;
  if (!contactId) return;
  const contact = (await api<{ data: Record<string, unknown> }>(`/contatos/${contactId}`)).data;
  if (digits(String(contact.numeroDocumento ?? ''))) return;
  const label = company ? 'CNPJ' : 'CPF';
  const found = await api<{ data?: { id: number; nome?: string; numeroDocumento?: string }[] }>(`/contatos?numeroDocumento=${doc}&limite=1`);
  const owner = found.data?.[0];
  // Conferimos o documento devolvido: o pedido nunca pode ir para o contato de outra pessoa.
  if (owner && owner.id !== contactId && digits(owner.numeroDocumento ?? '') === doc) {
    // Também aqui o PUT substitui o pedido inteiro: devolvemos tudo como estava, só com o outro contato.
    const { id: _saleId, ...order } = sale;
    await api(`/pedidos/vendas/${blingOrderId}`, 'PUT', { ...order, contato: { id: owner.id } });
    await event(orderId, `O ${label} já estava no contato "${owner.nome ?? owner.id}" do Bling: o pedido foi passado para ele. Confira o endereço na nota antes de enviar à SEFAZ.`);
    return;
  }
  // O PUT substitui o contato inteiro: devolvemos tudo o que o Bling já tinha, só com o documento preenchido.
  const { id: _id, ...current } = contact;
  await api(`/contatos/${contactId}`, 'PUT', { ...current, tipo: company ? 'J' : 'F', numeroDocumento: doc });
  await event(orderId, `${label} que faltava foi preenchido no contato do Bling.`);
}

/** Gera a NF-e como rascunho no Bling. Quem confere e envia à SEFAZ é uma pessoa (sendNfe). */
export async function generateNfe(orderId: number): Promise<{ ok: boolean; message: string }> {
  const o = await db.order.findUnique({ where: { id: orderId } });
  if (!o) return { ok: false, message: 'Pedido não encontrado.' };
  if (!o.blingOrderId) return { ok: false, message: 'Envie o pedido ao Bling primeiro.' };
  if (validId(o.blingNfeId)) return { ok: true, message: `A NF-e já foi gerada no Bling (id ${o.blingNfeId}).` };
  try {
    await completeContactDocument(o.id, o.blingOrderId);
    const r = await api<{ data: { id?: number | string; idNotaFiscal?: number | string; numero?: string | number } }>(`/pedidos/vendas/${o.blingOrderId}/gerar-nfe`, 'POST');
    const nfeId = await resolveNfeId({ id: o.id, blingOrderId: o.blingOrderId, blingNfeId: '' }, [r.data?.id, r.data?.idNotaFiscal].find(validId));
    if (!nfeId) throw new Error('O Bling gerou a NF-e, mas não informou o número de identificação dela. Use "Sincronizar" em instantes ou confira no Bling.');
    await db.order.update({ where: { id: o.id }, data: { blingNfeId: nfeId, nfeStatus: 'na_fila', nfeError: '', nfeNumber: r.data?.numero ? String(r.data.numero) : o.nfeNumber } });
    await event(o.id, 'NF-e gerada no Bling como rascunho. Confira e envie à SEFAZ.');
    return { ok: true, message: 'NF-e gerada no Bling (rascunho). Confira os dados e envie à SEFAZ.' };
  } catch (e) {
    const message = (e as Error).message;
    await db.order.update({ where: { id: o.id }, data: { nfeStatus: 'erro', nfeError: message.slice(0, 500) } });
    return { ok: false, message };
  }
}

/** Manda a NF-e (já gerada) para a SEFAZ. Só por ação de uma pessoa no painel. */
export async function sendNfe(orderId: number): Promise<{ ok: boolean; message: string }> {
  const o = await db.order.findUnique({ where: { id: orderId } });
  if (!o?.blingNfeId) return { ok: false, message: 'Gere a NF-e no Bling primeiro.' };
  if (o.nfeStatus === 'emitida') return { ok: true, message: 'A NF-e já está emitida.' };
  try {
    const nfeId = await resolveNfeId(o);
    if (!nfeId) return { ok: false, message: 'Não achei a NF-e deste pedido no Bling. Confira lá ou gere de novo.' };
    await api(`/nfe/${nfeId}/enviar`, 'POST');
    await event(o.id, 'NF-e enviada à SEFAZ pelo Bling.');
    await syncOrder(orderId).catch(() => undefined);
    return { ok: true, message: 'NF-e enviada à SEFAZ. Use "Sincronizar" em instantes para ver a autorização.' };
  } catch (e) {
    const message = (e as Error).message;
    await db.order.update({ where: { id: o.id }, data: { nfeStatus: 'erro', nfeError: message.slice(0, 500) } });
    return { ok: false, message };
  }
}

/** Situação da NF-e no Bling → situação na loja. */
function nfeState(code: number): 'emitida' | 'erro' | 'na_fila' {
  if (code === 5 || code === 6 || code === 7) return 'emitida'; // autorizada, emitida DANFE, registrada
  if (code === 2 || code === 4 || code === 9 || code === 11) return 'erro'; // cancelada, rejeitada, denegada, bloqueada
  return 'na_fila';
}
const STATE_TEXT: Record<number, string> = { 2: 'NF-e cancelada no Bling.', 4: 'NF-e rejeitada pela SEFAZ. Veja o motivo no Bling.', 9: 'NF-e denegada pela SEFAZ.', 11: 'NF-e bloqueada no Bling.' };

/** Puxa do Bling a situação da NF-e e o código de rastreio. */
export async function syncOrder(orderId: number): Promise<{ ok: boolean; message: string }> {
  const o = await db.order.findUnique({ where: { id: orderId }, include: { customer: true } });
  if (!o?.blingOrderId) return { ok: false, message: 'Este pedido ainda não está no Bling.' };
  try {
    const notes: string[] = [];
    const data: Record<string, string> = {};
    // Corrige pedidos que ficaram com id de NF-e inválido (ex.: "undefined") buscando o id certo no Bling.
    const nfeId = o.blingNfeId ? await resolveNfeId(o) : '';
    if (nfeId) {
      const n = (await api<{ data: { numero?: string | number; situacao?: number; linkPDF?: string; linkDanfe?: string } }>(`/nfe/${nfeId}`)).data;
      const st = nfeState(Number(n.situacao));
      const link = [n.linkPDF, n.linkDanfe].find((u) => typeof u === 'string' && u.startsWith('https://')) ?? '';
      if (st !== o.nfeStatus) { data.nfeStatus = st; notes.push(st === 'emitida' ? `NF-e ${n.numero ?? ''} autorizada.` : STATE_TEXT[Number(n.situacao)] ?? 'NF-e aguardando autorização.'); }
      if (n.numero && String(n.numero) !== o.nfeNumber) data.nfeNumber = String(n.numero);
      if (link && link !== o.nfeUrl) data.nfeUrl = link;
      data.nfeError = st === 'erro' ? STATE_TEXT[Number(n.situacao)] ?? 'Problema na NF-e: veja no Bling.' : '';
    }
    const p = (await api<{ data: { transporte?: { volumes?: { codigoRastreamento?: string }[] } } }>(`/pedidos/vendas/${o.blingOrderId}`)).data;
    const code = (p.transporte?.volumes ?? []).map((v) => (v.codigoRastreamento ?? '').trim()).find(Boolean) ?? '';
    let newTracking = false;
    if (code && code !== o.trackingCode) { data.trackingCode = code.slice(0, 60); newTracking = true; notes.push(`Código de rastreio recebido do Bling: ${code}.`); }
    if (Object.keys(data).length) await db.order.update({ where: { id: o.id }, data });
    for (const t of notes) await event(o.id, t);
    if (newTracking) {
      // Com o código em mãos o pedido está a caminho.
      await db.order.updateMany({ where: { id: o.id, status: { in: ['pago', 'separando'] } }, data: { status: 'enviado' } });
      await queueEmail(o.customer.email, `Rastreio do pedido ${o.code}`, o.code);
    }
    return { ok: true, message: notes.length ? notes.join(' ') : 'Nada novo no Bling para este pedido.' };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

/** Envia ao Bling o que ficou na fila (modo automático) e atualiza o que está em andamento. */
export async function syncPending(): Promise<{ sent: number; synced: number; failed: number }> {
  const out = { sent: 0, synced: 0, failed: 0 };
  if (!(await blingConnected())) return out;
  if (await autoSendOn()) {
    const queue = await db.order.findMany({ where: { paymentStatus: 'aprovado', blingOrderId: '', nfeStatus: 'aguardando_integracao', status: { not: 'cancelado' }, createdAt: { gte: new Date(Date.now() - 7 * 86_400_000) } }, orderBy: { id: 'asc' }, take: 5 });
    for (const o of queue) { (await sendOrderToBling(o.id)).ok ? out.sent++ : out.failed++; await sleep(400); }
  }
  const open = await db.order.findMany({
    where: { blingOrderId: { not: '' }, status: { notIn: ['cancelado', 'entregue'] }, createdAt: { gte: new Date(Date.now() - 60 * 86_400_000) }, OR: [{ nfeStatus: { not: 'emitida' } }, { trackingCode: '' }] },
    orderBy: { updatedAt: 'asc' }, take: 12,
  });
  for (const o of open) { (await syncOrder(o.id)).ok ? out.synced++ : out.failed++; await sleep(400); }
  return out;
}

let lastRun = 0;
/** Carona nas visitas da loja (como o resto da fila): no máximo uma rodada a cada 5 minutos. */
export async function maybeSync() {
  if (Date.now() - lastRun < 5 * 60_000) return;
  lastRun = Date.now();
  try { await syncPending(); } catch (e) { console.error('[bling-sync]', (e as Error).message); }
}

/** Para pedido recém-pago: manda ao Bling na hora, se o modo automático estiver ligado. */
export async function autoSend(orderId: number) {
  try {
    if (!(await autoSendOn()) || !(await blingConnected())) return;
    const r = await sendOrderToBling(orderId);
    if (!r.ok) console.error('[bling] não enviou o pedido', orderId, r.message);
  } catch (e) {
    console.error('[bling] autoSend', (e as Error).message);
  }
}
