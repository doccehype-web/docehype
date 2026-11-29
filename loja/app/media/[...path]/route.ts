// Serve as imagens e vídeos enviados (public/uploads), direto do disco do servidor.
// Imagens aceitam ?w=<largura>: gera uma versão menor sob demanda (sharp), guarda em disco e reaproveita.
// Assim o celular baixa uma foto de ~15 KB em vez da original de ~200 KB.
import { mkdir, open, readFile, rename, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { MEDIA_WIDTHS } from '@/lib/img';

const TYPES: Record<string, string> = { '.webp': 'image/webp', '.mp4': 'video/mp4', '.webm': 'video/webm' };
const notFound = () => new Response('Não encontrado', { status: 404 });
const CACHE = '.cache';
const IMMUTABLE = 'public, max-age=31536000, immutable';

/** Menor largura permitida que cobre o pedido (evita gerar um arquivo para cada número inventado). */
function pickWidth(raw: string | null) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return MEDIA_WIDTHS.find((w) => w >= n) ?? 0;
}

async function resized(file: string, base: string, width: number) {
  const rel = path.relative(base, file);
  const out = path.join(base, CACHE, String(width), rel);
  try {
    return await readFile(out);
  } catch {
    // ainda não existe: gera
  }
  const buf = await sharp(file, { limitInputPixels: 40_000_000 }).resize({ width, withoutEnlargement: true }).webp({ quality: 78, effort: 4 }).toBuffer();
  try {
    await mkdir(path.dirname(out), { recursive: true });
    const tmp = `${out}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(tmp, buf);
    await rename(tmp, out);
  } catch {
    // falhar em guardar o cache não impede de responder
  }
  return buf;
}

export async function GET(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const base = path.join(process.cwd(), 'public', 'uploads');
  const parts = (await params).path;
  const file = path.resolve(base, ...parts);
  const type = TYPES[path.extname(file).toLowerCase()];
  if (!file.startsWith(base + path.sep) || !type || parts[0] === CACHE) return notFound();
  try {
    const { size } = await stat(file);
    const width = type === 'image/webp' ? pickWidth(new URL(req.url).searchParams.get('w')) : 0;
    if (width) {
      const buf = await resized(file, base, width);
      // Se a versão não ficou menor que a original, entrega a original.
      if (buf.length < size) return new Response(new Uint8Array(buf), { headers: { 'Content-Type': type, 'Content-Length': String(buf.length), 'Cache-Control': IMMUTABLE } });
    }
    const headers: Record<string, string> = { 'Content-Type': type, 'Cache-Control': IMMUTABLE, 'Accept-Ranges': 'bytes' };
    // Pedidos parciais (Range) são necessários para vídeo tocar no iPhone e permitir avançar.
    const range = req.headers.get('range')?.match(/^bytes=(\d*)-(\d*)$/);
    let start = 0, end = size - 1, status = 200;
    if (range && (range[1] || range[2])) {
      start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
      end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
      if (start > end || start >= size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
      end = Math.min(end, start + 4 * 1024 * 1024 - 1);
      status = 206;
      headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
    }
    const handle = await open(file, 'r');
    try {
      const buffer = Buffer.alloc(end - start + 1);
      await handle.read(buffer, 0, buffer.length, start);
      headers['Content-Length'] = String(buffer.length);
      return new Response(new Uint8Array(buffer), { status, headers });
    } finally {
      await handle.close();
    }
  } catch {
    return notFound();
  }
}
