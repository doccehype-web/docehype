// Analytics próprio da loja: sem cookie e sem mandar nada para terceiros.
// A localização sai de uma base de IP que fica no próprio servidor; o IP é guardado só com o final apagado.
import { createHmac, randomBytes } from 'node:crypto';
import { db } from './db';

const BOT = /bot|crawl|spider|slurp|facebookexternalhit|^whatsapp|lighthouse|pingdom|uptime|monitor|curl|wget|python|node-fetch|axios/i;

let salt = '';
async function getSalt() {
  if (salt) return salt;
  const row = await db.setting.upsert({ where: { key: 'analyticsSalt' }, create: { key: 'analyticsSalt', value: randomBytes(24).toString('hex') }, update: {} });
  return (salt = row.value);
}

export function anonymizeIp(ip: string) {
  const v4 = ip.match(/(\d{1,3}\.\d{1,3}\.\d{1,3})\.\d{1,3}$/);
  if (v4) return `${v4[1]}.0`;
  return ip.includes(':') ? `${ip.split(':').slice(0, 3).join(':')}::` : '';
}

async function locate(ip: string) {
  try {
    const geo = (await import('geoip-lite')).default.lookup(ip);
    return { country: geo?.country ?? '', region: geo?.region ?? '', city: geo?.city ?? '' };
  } catch (e) {
    console.error('[analytics] localização:', (e as Error).message);
    return { country: '', region: '', city: '' };
  }
}

/** Tira consulta e códigos de pedido/senha do endereço antes de guardar. */
export function cleanPath(raw: string) {
  const path = raw.split(/[?#]/)[0].slice(0, 150);
  if (!path.startsWith('/') || path.startsWith('//') || /^\/(admin|api)(\/|$)/.test(path)) return '';
  return path.replace(/^\/pedido\/.*/, '/pedido').replace(/^\/conta\/(?!pedidos).+/, '/conta').replace(/^\/quiz\/resultado\/.*/, '/quiz/resultado');
}

const KNOWN: [RegExp, string][] = [[/instagram|^ig$/, 'Instagram'], [/google/, 'Google'], [/facebook|^fb$/, 'Facebook'], [/whatsapp|wa\.me/, 'WhatsApp'], [/tiktok/, 'TikTok'], [/youtube|youtu\.be/, 'YouTube'], [/bing/, 'Bing'], [/recuperacao/, 'E-mail de carrinho']];
export function sourceOf(utm: string, referrer: string, host: string) {
  let raw = utm.toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 40);
  if (!raw && referrer) {
    try {
      const h = new URL(referrer).hostname.replace(/^www\./, '');
      if (h && h !== host.split(':')[0].replace(/^www\./, '')) raw = h.slice(0, 60);
    } catch { /* origem inválida */ }
  }
  if (!raw) return '';
  return KNOWN.find(([re]) => re.test(raw))?.[1] ?? raw;
}

const deviceOf = (ua: string) => (/ipad|tablet/i.test(ua) ? 'tablet' : /mobi|iphone|android/i.test(ua) ? 'celular' : 'computador');

let lastCleanup = 0;
export async function recordVisit(v: { ip: string; ua: string; path: string; referrer: string; utm: string; host: string }) {
  const path = cleanPath(v.path);
  if (!path || !v.ua || BOT.test(v.ua)) return;
  const month = new Date().toISOString().slice(0, 7); // o código da pessoa muda a cada mês
  const visitor = createHmac('sha256', await getSalt()).update(`${month}|${v.ip}|${v.ua}`).digest('hex').slice(0, 20);
  await db.visit.create({ data: { visitor, path, source: sourceOf(v.utm, v.referrer, v.host), device: deviceOf(v.ua), ip: anonymizeIp(v.ip), ...(await locate(v.ip)) } });
  if (Date.now() - lastCleanup > 86400_000) {
    lastCleanup = Date.now();
    await db.visit.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 400 * 86400_000) } } });
  }
}
