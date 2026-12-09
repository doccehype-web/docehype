'use client';
// Meta Pixel, GA4, Google Ads e GTM. Só carregam DEPOIS do consentimento (LGPD)
// e somente se os IDs estiverem preenchidos em Admin → Configurações.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

export type TrackingIds = { clarityId: string; metaPixelId: string; gaId: string; gtmId: string; googleAdsId: string; googleAdsPurchaseLabel: string };
type Payload = { value?: number; orderId?: string; items?: { id: number | string; name: string; price: number; qty?: number }[] };
type W = Window & { dataLayer?: unknown[]; gtag?: (...a: unknown[]) => void; fbq?: any; _fbq?: any; dhAds?: string; dhQueue?: [string, Payload][] };

const META: Record<string, string> = { view_item: 'ViewContent', add_to_cart: 'AddToCart', begin_checkout: 'InitiateCheckout', purchase: 'Purchase' };

export function track(event: 'view_item' | 'add_to_cart' | 'begin_checkout' | 'purchase', p: Payload) {
  const w = window as W;
  if (!w.dataLayer) { (w.dhQueue ??= []).push([event, p]); return; }
  const value = (p.value ?? 0) / 100;
  const items = (p.items ?? []).map((i) => ({ item_id: String(i.id), item_name: i.name, price: i.price / 100, quantity: i.qty ?? 1 }));
  w.dataLayer.push({ event: `dh_${event}`, value, currency: 'BRL', items, transaction_id: p.orderId });
  w.gtag?.('event', event, { value, currency: 'BRL', items, transaction_id: p.orderId });
  if (event === 'purchase' && w.dhAds) w.gtag?.('event', 'conversion', { send_to: w.dhAds, value, currency: 'BRL', transaction_id: p.orderId });
  w.fbq?.('track', META[event], { value, currency: 'BRL', content_type: 'product', content_ids: items.map((i) => i.item_id) }, p.orderId ? { eventID: p.orderId } : undefined);
}

function addScript(src: string) {
  const s = document.createElement('script');
  s.async = true; s.src = src; document.head.appendChild(s);
}
function boot(ids: TrackingIds) {
  const w = window as W;
  if (w.dataLayer) return;
  w.dataLayer = [];
  const safe = (v: string) => /^[A-Za-z0-9_-]+$/.test(v);
  if (ids.gtmId && safe(ids.gtmId)) { w.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' }); addScript(`https://www.googletagmanager.com/gtm.js?id=${ids.gtmId}`); }
  const gtagIds = [ids.gaId, ids.googleAdsId].filter((v) => v && safe(v));
  if (gtagIds.length) {
    // gtag exige o objeto "arguments" no dataLayer
    w.gtag = function () { w.dataLayer!.push(arguments); };
    addScript(`https://www.googletagmanager.com/gtag/js?id=${gtagIds[0]}`);
    w.gtag('js', new Date()); gtagIds.forEach((id) => w.gtag!('config', id));
    if (ids.googleAdsId && ids.googleAdsPurchaseLabel) w.dhAds = `${ids.googleAdsId}/${ids.googleAdsPurchaseLabel}`;
  }
  if (ids.metaPixelId && safe(ids.metaPixelId)) {
    const f: any = function (...a: unknown[]) { f.callMethod ? f.callMethod(...a) : f.queue.push(a); };
    f.push = f; f.loaded = true; f.version = '2.0'; f.queue = [];
    w.fbq = f; w._fbq = f;
    addScript('https://connect.facebook.net/en_US/fbevents.js');
    f('init', ids.metaPixelId); f('track', 'PageView');
  }
  if (ids.clarityId && safe(ids.clarityId)) {
    const c: any = w;
    c.clarity = c.clarity || function (...a: unknown[]) { (c.clarity.q = c.clarity.q || []).push(a); };
    addScript(`https://www.clarity.ms/tag/${ids.clarityId}`);
    c.clarity('consent');
  }
  const queued = w.dhQueue ?? []; w.dhQueue = [];
  queued.forEach(([e, p]) => track(e as Parameters<typeof track>[0], p));
}

export function Consent({ ids }: { ids: TrackingIds }) {
  const [choice, setChoice] = useState<string | null>('loading');
  const path = usePathname();
  useEffect(() => { try { setChoice(localStorage.getItem('dh_consent')); } catch { setChoice(null); } }, []);
  useEffect(() => { if (choice === 'all') boot(ids); }, [choice, ids]);
  useEffect(() => { (window as W).fbq?.('track', 'PageView'); }, [path]);
  const choose = (v: string) => { try { localStorage.setItem('dh_consent', v); } catch { /* ignora */ } setChoice(v); window.dispatchEvent(new Event('dh-consent')); };
  if (choice) return null;
  return (
    <div className="cookie card" role="dialog" aria-label="Aviso de cookies">
      🍪 <strong>Cookie bom é cookie com escolha.</strong> Usamos cookies essenciais para a loja funcionar e, se você permitir, cookies de medição e anúncios. <Link href="/politicas/politica-de-privacidade">Política de privacidade</Link>.
      <div>
        <button className="btn btn-sm btn-lime" onClick={() => choose('all')}>Aceitar todos</button>
        <button className="btn btn-sm btn-white" onClick={() => choose('essential')}>Só os essenciais</button>
      </div>
    </div>
  );
}

export function TrackOnce({ event, data, onceKey }: { event: Parameters<typeof track>[0]; data: Payload; onceKey?: string }) {
  useEffect(() => {
    if (onceKey) {
      try { if (localStorage.getItem(onceKey)) return; localStorage.setItem(onceKey, '1'); } catch { /* ignora */ }
    }
    track(event, data);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
