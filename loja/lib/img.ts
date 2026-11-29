// Imagens responsivas: o navegador escolhe, entre as larguras abaixo, a menor que serve para o tamanho em tela.
// Só vale para as imagens enviadas pelo painel (/media/....webp); o resto (logo, bandeiras) passa direto.

/** Larguras que o servidor aceita gerar (ver app/media). */
export const MEDIA_WIDTHS = [160, 240, 360, 480, 640, 800, 1024, 1280, 1600];

const isMedia = (url: string) => url.startsWith('/media/') && url.split('?')[0].endsWith('.webp');

/** srcSet + sizes para <img>. `sizes` diz quanto da tela a imagem ocupa (ex.: '(max-width:700px) 50vw, 280px'). */
export function responsive(url: string | null | undefined, sizes: string, widths: number[] = [240, 360, 480, 640, 800, 1024], full?: number) {
  if (!url || !isMedia(url)) return { src: url ?? undefined };
  const set = widths.map((w) => `${url}?w=${w} ${w}w`);
  if (full) set.push(`${url} ${full}w`); // a original, sem redimensionar
  return { src: url, srcSet: set.join(', '), sizes };
}
