// Cálculo de frete real pela API do Melhor Envio (POST /api/v2/me/shipment/calculate).
// O token é o mesmo de Admin → Integrações. Se for de produção ou de sandbox, o sistema descobre sozinho.
import { getSecret } from './integrations';
import { getSettings } from './settings';

export type Parcel = { weightGrams: number; heightCm: number; widthCm: number; lengthCm: number };
export type LiveOption = { service: number; name: string; price: number; days: number };

const HOSTS = process.env.MELHOR_ENVIO_URL ? [process.env.MELHOR_ENVIO_URL.replace(/\/$/, '')] : ['https://melhorenvio.com.br', 'https://sandbox.melhorenvio.com.br'];
let knownHost: string | null = null;

// O carrinho recalcula a cada alteração: guarda a resposta por alguns minutos para não bater na API à toa.
const CACHE_MS = 10 * 60_000;
const cache = new Map<string, { at: number; value: LiveOption[] }>();

const digits = (v: string) => v.replace(/\D/g, '');
export const hasMelhorEnvio = async () => !!(await getSecret('MELHOR_ENVIO_TOKEN'));

type RawService = { id?: number; name?: string; price?: string | number; custom_price?: string | number; delivery_time?: number; delivery_range?: { min?: number; max?: number }; company?: { name?: string }; error?: string };

/** Mínimos aceitos pelos Correios; abaixo disso o Melhor Envio recusa o serviço. */
function normalize(p: Parcel) {
  return {
    weight: Math.max(0.1, Math.round(p.weightGrams) / 1000),
    height: Math.max(2, Math.ceil(p.heightCm)), width: Math.max(11, Math.ceil(p.widthCm)), length: Math.max(16, Math.ceil(p.lengthCm)),
  };
}

/** Consulta o Melhor Envio. Lança erro com mensagem em português quando não consegue. */
export async function calculate(destCep: string, parcel: Parcel, insuranceCents: number): Promise<LiveOption[]> {
  const token = await getSecret('MELHOR_ENVIO_TOKEN');
  if (!token) throw new Error('Melhor Envio: token não configurado.');
  const settings = await getSettings();
  const from = digits(settings.originCep), to = digits(destCep);
  if (from.length !== 8) throw new Error('Preencha o CEP de origem em Admin → Configurações.');
  if (to.length !== 8) throw new Error('CEP de destino inválido.');
  const pk = normalize(parcel);
  const insurance = Math.min(1000, Math.max(0, Math.round(insuranceCents) / 100));

  const key = [from, to, pk.weight, pk.height, pk.width, pk.length, Math.ceil(insurance / 25)].join('|');
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;

  const ua = `Doce Hype Loja (${settings.email || 'contato@docehype.com.br'})`;
  const body = JSON.stringify({
    from: { postal_code: from }, to: { postal_code: to },
    package: { height: pk.height, width: pk.width, length: pk.length, weight: pk.weight },
    options: { insurance_value: insurance, receipt: false, own_hand: false },
  });
  let lastStatus = 0;
  for (const host of knownHost ? [knownHost] : HOSTS) {
    const r = await fetch(`${host}/api/v2/me/shipment/calculate`, {
      method: 'POST', body, signal: AbortSignal.timeout(7000),
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', 'Content-Type': 'application/json', 'User-Agent': ua },
    });
    lastStatus = r.status;
    if (r.status === 401 || r.status === 403) continue; // pode ser token do outro ambiente
    if (!r.ok) throw new Error(`Melhor Envio respondeu ${r.status}.`);
    knownHost = host;
    const list = (await r.json()) as RawService[] | { message?: string };
    if (!Array.isArray(list)) throw new Error(`Melhor Envio: ${list.message || 'resposta inesperada'}.`);
    const value = list
      .filter((s) => s.id && !s.error && Number(s.custom_price ?? s.price) > 0)
      .map((s) => {
        const company = s.company?.name ?? '';
        const name = s.name ?? 'Entrega';
        return {
          service: Number(s.id),
          name: !company || company.toLowerCase() === 'correios' ? name : `${company} ${name}`,
          price: Math.round(Number(s.custom_price ?? s.price) * 100),
          days: Math.max(1, Math.round(Number(s.delivery_range?.max ?? s.delivery_time ?? 1))),
        };
      })
      .sort((a, b) => a.price - b.price);
    if (cache.size > 500) cache.clear();
    cache.set(key, { at: Date.now(), value });
    return value;
  }
  throw new Error(lastStatus === 401 || lastStatus === 403 ? 'Melhor Envio: token recusado (precisa do acesso "shipping-calculate").' : 'Melhor Envio indisponível.');
}

/** Para os testes: esquece o ambiente descoberto e o cache. */
export function resetMelhorEnvioCache() { knownHost = null; cache.clear(); }
