// Serve as imagens e vídeos enviados (public/uploads). Em produção, trocar por S3/R2 + CDN.
import { open, stat } from 'node:fs/promises';
import path from 'node:path';

const TYPES: Record<string, string> = { '.webp': 'image/webp', '.mp4': 'video/mp4', '.webm': 'video/webm' };
const notFound = () => new Response('Não encontrado', { status: 404 });

export async function GET(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const base = path.join(process.cwd(), 'public', 'uploads');
  const file = path.resolve(base, ...(await params).path);
  const type = TYPES[path.extname(file).toLowerCase()];
  if (!file.startsWith(base + path.sep) || !type) return notFound();
  try {
    const { size } = await stat(file);
    const headers: Record<string, string> = { 'Content-Type': type, 'Cache-Control': 'public, max-age=31536000, immutable', 'Accept-Ranges': 'bytes' };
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
