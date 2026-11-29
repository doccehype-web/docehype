// Hype no Cinema: tipos de obra e leitura segura do link de vídeo (só YouTube e Vimeo viram player).
export const KINDS: Record<string, string> = { filme: 'Filme', serie: 'Série', anime: 'Anime', jogo: 'Jogo' };
export const kindLabel = (k: string) => KINDS[k] ?? 'Filme';

/** Devolve o endereço do player (https) ou null. Nunca aceita outro domínio: o link vira <iframe>. */
export function videoEmbed(raw: string): string | null {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { return null; }
  if (u.protocol !== 'https:') return null;
  const host = u.hostname.replace(/^www\.|^m\./, '');
  let id = '';
  if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (u.pathname === '/watch') id = u.searchParams.get('v') ?? '';
    else { const m = /^\/(?:embed|shorts|live)\/([^/?]+)/.exec(u.pathname); id = m?.[1] ?? ''; }
  }
  if (/^[\w-]{11}$/.test(id)) {
    const start = Number(u.searchParams.get('t')?.replace(/s$/, '') ?? u.searchParams.get('start') ?? 0);
    return `https://www.youtube-nocookie.com/embed/${id}${Number.isFinite(start) && start > 0 ? `?start=${Math.floor(start)}` : ''}`;
  }
  if (host === 'vimeo.com') { const m = /^\/(\d{6,12})/.exec(u.pathname); if (m) return `https://player.vimeo.com/video/${m[1]}`; }
  return null;
}
