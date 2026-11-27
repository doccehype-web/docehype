// Fonte do carrossel do Instagram:
// 1) com a chave em Admin → Integrações (ou INSTAGRAM_ACCESS_TOKEN no ambiente), puxa sozinho as publicações pela API oficial;
// 2) sem a chave, usa os links cadastrados em Admin → Instagram.
import { db } from './db';
import { parseInstagram } from './embeds';
import { getSecret } from './integrations';
import type { FeedItem } from '@/components/instagram';

let cache: { at: number; items: FeedItem[] } | null = null;

async function fromApi(token: string): Promise<FeedItem[]> {
  if (cache && Date.now() - cache.at < 3600_000) return cache.items;
  try {
    const url = new URL('https://graph.instagram.com/me/media');
    url.searchParams.set('fields', 'id,caption,media_type,media_url,thumbnail_url,permalink');
    url.searchParams.set('limit', '12');
    url.searchParams.set('access_token', token);
    const res = await fetch(url, { signal: AbortSignal.timeout(6000), cache: 'no-store' });
    if (!res.ok) throw new Error(`Instagram respondeu ${res.status}`);
    const { data } = (await res.json()) as { data: { id: string; caption?: string; media_type: string; media_url?: string; thumbnail_url?: string; permalink: string }[] };
    const items = data.flatMap((m) => {
      const parsed = parseInstagram(m.permalink);
      const cover = (m.media_type === 'VIDEO' ? m.thumbnail_url : m.media_url) ?? '';
      return parsed ? [{ ...parsed, key: m.id, cover, caption: (m.caption ?? '').split('\n')[0].slice(0, 90) }] : [];
    });
    cache = { at: Date.now(), items };
    return items;
  } catch (e) {
    console.error('[instagram]', (e as Error).message);
    return cache?.items ?? [];
  }
}

export const instagramConnected = async () => !!(await getSecret('INSTAGRAM_ACCESS_TOKEN'));

export async function instagramFeed(): Promise<FeedItem[]> {
  const token = await getSecret('INSTAGRAM_ACCESS_TOKEN');
  if (token) {
    const auto = await fromApi(token);
    if (auto.length) return auto;
  }
  const rows = await db.instagramPost.findMany({ where: { active: true }, orderBy: [{ position: 'asc' }, { id: 'desc' }], take: 12 });
  return rows.flatMap((r) => {
    const parsed = parseInstagram(r.url);
    return parsed ? [{ ...parsed, key: String(r.id), cover: r.cover, caption: r.caption }] : [];
  });
}
