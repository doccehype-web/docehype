import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { blackBackgroundToAlpha, cutout } from './cutout.mjs';

function ensureWritableDisk() {
  if (process.env.VERCEL) throw new Error('Envie arquivos pela loja local: na demonstração online (Vercel) o envio ainda não está disponível.');
}

/** Reprocessa a imagem com sharp (descarta o que não for imagem) e grava em webp. */
export async function saveImage(file: File, folder: 'produtos' | 'banners' | 'blog' | 'avaliacoes', maxWidth = 1600, removeBackground = false, blackBackground = false) {
  ensureWritableDisk();
  if (file.size > 10 * 1024 * 1024) throw new Error('Imagem maior que 10 MB.');
  let buf: Buffer = await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 40_000_000 })
    .rotate().resize({ width: maxWidth, withoutEnlargement: true }).webp({ quality: 82, effort: 5 }).toBuffer();
  if (removeBackground) buf = await cutout(buf);
  if (blackBackground) buf = await blackBackgroundToAlpha(buf, { maxWidth });
  const name = `${Date.now()}-${randomBytes(4).toString('hex')}.webp`;
  const dir = path.join(process.cwd(), 'public', 'uploads', folder);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, name), buf);
  return `/media/${folder}/${name}`;
}
export const isFile = (v: FormDataEntryValue | null): v is File => typeof v === 'object' && v !== null && v.size > 0;

/** Vídeo curto do blog: confere a assinatura do arquivo (MP4 ou WebM) antes de gravar. */
export async function saveVideo(file: File) {
  ensureWritableDisk();
  if (file.size > 80 * 1024 * 1024) throw new Error('Vídeo maior que 80 MB. Para vídeos longos, use o YouTube.');
  const buf = Buffer.from(await file.arrayBuffer());
  const ext = buf.subarray(4, 8).toString('latin1') === 'ftyp' ? 'mp4' : buf.readUInt32BE(0) === 0x1a45dfa3 ? 'webm' : '';
  if (!ext) throw new Error('Envie um vídeo MP4 ou WebM.');
  const name = `${Date.now()}-${randomBytes(4).toString('hex')}.${ext}`;
  const dir = path.join(process.cwd(), 'public', 'uploads', 'blog');
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, name), buf);
  return `/media/blog/${name}`;
}
