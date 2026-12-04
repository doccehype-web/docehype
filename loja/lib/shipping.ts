// Frete: com o token do Melhor Envio configurado, o valor vem da calculadora real deles (Correios, Jadlog etc.).
// A tabela do painel (Admin → Frete) continua valendo para "frete grátis acima de X" e como reserva
// se o Melhor Envio estiver fora do ar ou faltar o CEP de origem.
import { db } from './db';
import { calculate, hasMelhorEnvio, type Parcel } from './melhor-envio';
import { getSettings } from './settings';

const RANGES: [number, number, string][] = [
  [1000, 19999, 'SP'], [20000, 28999, 'RJ'], [29000, 29999, 'ES'], [30000, 39999, 'MG'], [40000, 48999, 'BA'], [49000, 49999, 'SE'],
  [50000, 56999, 'PE'], [57000, 57999, 'AL'], [58000, 58999, 'PB'], [59000, 59999, 'RN'], [60000, 63999, 'CE'], [64000, 64999, 'PI'],
  [65000, 65999, 'MA'], [66000, 68899, 'PA'], [68900, 68999, 'AP'], [69000, 69299, 'AM'], [69300, 69399, 'RR'], [69400, 69899, 'AM'],
  [69900, 69999, 'AC'], [70000, 72799, 'DF'], [72800, 72999, 'GO'], [73000, 73699, 'DF'], [73700, 76799, 'GO'], [76800, 76999, 'RO'],
  [77000, 77999, 'TO'], [78000, 78899, 'MT'], [79000, 79999, 'MS'], [80000, 87999, 'PR'], [88000, 89999, 'SC'], [90000, 99999, 'RS'],
];
export function ufFromCep(cep: string) {
  const d = cep.replace(/\D/g, '');
  if (d.length !== 8) return null;
  const p = Number(d.slice(0, 5));
  return RANGES.find(([a, b]) => p >= a && p <= b)?.[2] ?? null;
}

export type ShippingOption = { id: number; name: string; price: number; days: number; pickup?: boolean; local?: boolean; note?: string };
export type { Parcel };

/** Os serviços do Melhor Envio usam números a partir daqui, para nunca bater com o id de uma tarifa da tabela. */
export const LIVE_ID_BASE = 1_000_000;
/** Retirada no local: id fixo, abaixo dos serviços do Melhor Envio e acima de qualquer tarifa da tabela. */
export const PICKUP_ID = 999_001;
/** Fretes especiais (Admin → Frete): 3.000.000 + o número de cada um. */
export const SPECIAL_ID_BASE = 3_000_000;

/** Frete especial por faixa de CEP: nome, valor, aviso para o cliente e "grátis acima de" opcional. */
export type SpecialRate = { id: number; name: string; price: number; cepFrom: string; cepTo: string; note: string; freeAbove: number | null; active: boolean };

export function parseSpecials(json: string | undefined): SpecialRate[] {
  try {
    const raw = JSON.parse(json || '[]');
    if (!Array.isArray(raw)) return [];
    const out: SpecialRate[] = [];
    for (const r of raw.slice(0, 50)) {
      const id = Math.floor(Number(r?.id)), price = Math.floor(Number(r?.price));
      const cepFrom = String(r?.cepFrom ?? '').replace(/\D/g, ''), cepTo = String(r?.cepTo ?? '').replace(/\D/g, '');
      const name = String(r?.name ?? '').trim().slice(0, 60);
      if (!(id > 0) || !name || !(price >= 0) || cepFrom.length !== 8 || cepTo.length !== 8) continue;
      const free = Math.floor(Number(r?.freeAbove));
      out.push({ id, name, price, cepFrom, cepTo, note: String(r?.note ?? '').trim().slice(0, 200), freeAbove: free > 0 ? free : null, active: r?.active !== false });
    }
    return out;
  } catch { return []; }
}

const inRange = (cep: string, from: string, to: string) => {
  const d = cep.replace(/\D/g, '');
  return d.length === 8 && Number(d) >= Number(from) && Number(d) <= Number(to);
};

/** Fretes especiais ativos cuja faixa de CEP inclui o CEP do cliente. */
export async function specialOptions(cep: string, subtotal: number): Promise<ShippingOption[]> {
  const s = await getSettings();
  return parseSpecials(s.specialShipping)
    .filter((r) => r.active && inRange(cep, r.cepFrom, r.cepTo))
    .map((r) => ({ id: SPECIAL_ID_BASE + r.id, name: r.name, price: r.freeAbove != null && subtotal >= r.freeAbove ? 0 : r.price, days: 0, local: true, note: r.note }));
}

/** Aviso mostrado no pedido e no e-mail quando o frete escolhido foi a retirada ou um frete especial. */
export function localNote(s: { pickupOn: string; pickupName: string; pickupInfo: string; specialShipping: string }, method: string): { icon: string; title: string; text: string } | null {
  if (s.pickupOn === '1' && method === s.pickupName) return { icon: '🏬', title: 'Retirada no local.', text: s.pickupInfo || 'Avisamos você quando o pedido estiver pronto para retirar.' };
  const sp = parseSpecials(s.specialShipping).find((r) => r.name === method && r.note);
  return sp ? { icon: '🚚', title: `${sp.name}.`, text: sp.note } : null;
}

const DEFAULT_BOX = { heightCm: 10, widthCm: 15, lengthCm: 20 };

/** Junta os itens do carrinho em uma única caixa: maior base e altura pelo volume total. */
export function parcelOf(items: { qty: number; weightGrams: number; heightCm?: number; widthCm?: number; lengthCm?: number }[]): Parcel {
  let weight = 0, volume = 0, maxL = 0, maxW = 0, maxH = 0;
  for (const i of items) {
    const h = i.heightCm || DEFAULT_BOX.heightCm, w = i.widthCm || DEFAULT_BOX.widthCm, l = i.lengthCm || DEFAULT_BOX.lengthCm;
    weight += i.weightGrams * i.qty;
    volume += h * w * l * i.qty;
    maxL = Math.max(maxL, l); maxW = Math.max(maxW, w); maxH = Math.max(maxH, h);
  }
  if (!maxL) return { weightGrams: weight, ...DEFAULT_BOX };
  return { weightGrams: weight, lengthCm: maxL, widthCm: maxW, heightCm: Math.max(maxH, Math.ceil(volume / (maxL * maxW))) };
}

type Rate = Awaited<ReturnType<typeof db.shippingRate.findMany>>[number];
async function tableRates(uf: string) {
  const rates = await db.shippingRate.findMany({ where: { active: true } });
  // Uma tarifa específica do estado tem prioridade sobre a tarifa "*" de mesmo nome.
  const best = new Map<string, Rate>();
  for (const r of rates) {
    const states = r.states.split(',').map((s) => s.trim().toUpperCase());
    if (states.includes(uf)) best.set(r.name, r);
    else if (states.includes('*') && !best.has(r.name)) best.set(r.name, r);
  }
  return [...best.values()];
}

/** Retirada no local: grátis, só para CEPs da faixa configurada no painel (Admin → Frete). Vem por último na lista. */
export async function pickupOption(cep: string): Promise<ShippingOption | null> {
  const s = await getSettings();
  const d = cep.replace(/\D/g, '');
  if (s.pickupOn !== '1' || d.length !== 8) return null;
  const from = Number(s.pickupCepFrom.replace(/\D/g, '')), to = Number(s.pickupCepTo.replace(/\D/g, ''));
  if (!from || !to || Number(d) < from || Number(d) > to) return null;
  return { id: PICKUP_ID, name: s.pickupName || 'Retirada no local', price: 0, days: 0, pickup: true, note: s.pickupInfo };
}

/** Entrega + fretes especiais da faixa de CEP (ordenados por preço) + retirada no local (sempre por último). */
export async function quoteShipping(cep: string, weightGrams: number, subtotal: number, parcel?: Parcel): Promise<ShippingOption[]> {
  const [delivery, special, pickup] = await Promise.all([quoteDelivery(cep, weightGrams, subtotal, parcel), specialOptions(cep, subtotal), pickupOption(cep)]);
  const paid = [...delivery, ...special].sort((a, b) => a.price - b.price);
  return pickup ? [...paid, pickup] : paid;
}

async function quoteDelivery(cep: string, weightGrams: number, subtotal: number, parcel?: Parcel): Promise<ShippingOption[]> {
  const uf = ufFromCep(cep);
  if (!uf) return [];
  const rates = await tableRates(uf);
  const free = rates.filter((r) => r.freeAbove != null && subtotal >= r.freeAbove).map((r) => ({ id: r.id, name: r.name, days: r.days, price: 0 }));

  if (await hasMelhorEnvio()) {
    try {
      const live = await calculate(cep, parcel ?? { weightGrams, ...DEFAULT_BOX }, subtotal);
      if (live.length) {
        const options = live.slice(0, 6).map((o) => ({ id: LIVE_ID_BASE + o.service, name: o.name, price: o.price, days: o.days }));
        return [...free, ...options].sort((a, b) => a.price - b.price);
      }
      console.error('[frete] Melhor Envio não devolveu nenhum serviço para esse CEP/pacote; usando a tabela.');
    } catch (e) {
      console.error('[frete] Melhor Envio falhou; usando a tabela do painel:', (e as Error).message);
    }
  }

  const extra = Math.max(0, Math.ceil(weightGrams / 1000) - 1);
  return rates
    .map((r) => ({ id: r.id, name: r.name, days: r.days, price: r.freeAbove != null && subtotal >= r.freeAbove ? 0 : r.price + extra * r.extraKg }))
    .sort((a, b) => a.price - b.price);
}
