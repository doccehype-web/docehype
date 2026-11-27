// Reconhece links de Instagram, YouTube e vídeos. Só ids validados viram iframe.
export type Instagram = { kind: 'p' | 'reel'; code: string };

export function parseInstagram(url: string): Instagram | null {
  const m = url.trim().match(/^https?:\/\/(?:www\.)?instagram\.com\/(?:[A-Za-z0-9_.]+\/)?(p|reel|reels|tv)\/([A-Za-z0-9_-]{5,40})\/?(?:[?#]\S*)?$/);
  return m ? { kind: m[1] === 'p' ? 'p' : 'reel', code: m[2] } : null;
}
export const instagramUrl = (i: Instagram) => `https://www.instagram.com/${i.kind}/${i.code}/`;

export function parseYoutube(url: string): { id: string; short: boolean } | null {
  const m = url.trim().match(/^https?:\/\/(?:www\.|m\.)?(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:\S*&)?v=|shorts\/|embed\/|live\/))([A-Za-z0-9_-]{11})(?:[?&#]\S*)?$/);
  return m ? { id: m[1], short: url.includes('/shorts/') } : null;
}

export const isVideoUrl = (url: string) => /^(\/media\/blog\/[\w-]+|https:\/\/\S+)\.(mp4|webm)$/i.test(url.trim());
