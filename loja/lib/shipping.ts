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

export type ShippingOption = { id: number; name: string; price: number; days: number; pickup?: boolean; note?: string };
export type { Parcel };

/** Os serviços do Melhor Envio usam números a partir daqui, para nunca bater com o id de uma tarifa da tabela. */
export const LIVE_ID_BASE = 1_000_000;
/** Retirada no local: id fixo, abaixo dos serviços do Melhor Envio e acima de qualquer tarifa da tabela. */
export const PICKUP_ID = 999_001;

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

/** Entrega + retirada (quando o CEP é da faixa de retirada). */
export async function quoteShipping(cep: string, weightGrams: number, subtotal: number, parcel?: Parcel): Promise<ShippingOption[]> {
  const [delivery, pickup] = await Promise.all([quoteDelivery(cep, weightGrams, subtotal, parcel), pickupOption(cep)]);
  return pickup ? [...delivery, pickup] : delivery;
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
