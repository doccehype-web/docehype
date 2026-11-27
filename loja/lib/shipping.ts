// Frete por tabela (configurável no painel). A integração com Melhor Envio/Frenet
// entra na fase final substituindo apenas a função quoteShipping.
import { db } from './db';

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

export type ShippingOption = { id: number; name: string; price: number; days: number };

export async function quoteShipping(cep: string, weightGrams: number, subtotal: number): Promise<ShippingOption[]> {
  const uf = ufFromCep(cep);
  if (!uf) return [];
  const rates = await db.shippingRate.findMany({ where: { active: true } });
  // Uma tarifa específica do estado tem prioridade sobre a tarifa "*" de mesmo nome.
  const best = new Map<string, (typeof rates)[number]>();
  for (const r of rates) {
    const states = r.states.split(',').map((s) => s.trim().toUpperCase());
    if (states.includes(uf)) best.set(r.name, r);
    else if (states.includes('*') && !best.has(r.name)) best.set(r.name, r);
  }
  const extra = Math.max(0, Math.ceil(weightGrams / 1000) - 1);
  return [...best.values()]
    .map((r) => ({ id: r.id, name: r.name, days: r.days, price: r.freeAbove != null && subtotal >= r.freeAbove ? 0 : r.price + extra * r.extraKg }))
    .sort((a, b) => a.price - b.price);
}
