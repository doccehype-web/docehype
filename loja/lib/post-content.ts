// Divide o texto do post em trechos de texto e mídias. Um link sozinho em uma linha
// (YouTube, Instagram ou vídeo) vira o player correspondente.
import { renderMarkdown } from './markdown';
import { isVideoUrl, parseInstagram, parseYoutube, type Instagram } from './embeds';

export type Block =
  | { type: 'html'; html: string }
  | { type: 'youtube'; id: string; short: boolean }
  | ({ type: 'instagram' } & Instagram)
  | { type: 'video'; src: string };

function embed(line: string): Block | null {
  const url = line.trim().replace(/^<(.*)>$/, '$1');
  const yt = parseYoutube(url);
  if (yt) return { type: 'youtube', ...yt };
  const ig = parseInstagram(url);
  if (ig) return { type: 'instagram', ...ig };
  return isVideoUrl(url) ? { type: 'video', src: url } : null;
}

export function postBlocks(markdown: string): Block[] {
  const blocks: Block[] = [];
  let text: string[] = [];
  const flush = () => {
    if (text.join('').trim()) blocks.push({ type: 'html', html: renderMarkdown(text.join('\n')) });
    text = [];
  };
  for (const line of (markdown ?? '').split(/\r?\n/)) {
    const media = embed(line);
    if (media) { flush(); blocks.push(media); } else text.push(line);
  }
  flush();
  return blocks;
}

export const readingMinutes = (markdown: string) => Math.max(1, Math.round(markdown.split(/\s+/).length / 200));

/** Aceita slugs ou links de produto, separados por vírgula ou linha. */
export const parseProductSlugs = (value: string) =>
  [...new Set(value.split(/[,\n]/).map((v) => v.trim().replace(/^.*\/produtos\//, '').replace(/[/?#].*$/, '')).filter((v) => /^[a-z0-9-]+$/.test(v)))].slice(0, 8);
