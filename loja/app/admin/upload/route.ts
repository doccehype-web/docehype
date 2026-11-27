// Envio de imagem e vídeo pelo editor do blog. Exige login no painel.
import { getAdmin } from '@/lib/auth';
import { saveImage, saveVideo } from '@/lib/uploads';

const fail = (error: string, status = 400) => Response.json({ error }, { status });

export async function POST(req: Request) {
  if (!(await getAdmin())) return fail('Faça login novamente.', 401);
  const origin = req.headers.get('origin');
  if (origin && new URL(origin).host !== req.headers.get('host')) return fail('Origem não permitida.', 403);
  if (Number(req.headers.get('content-length') ?? 0) > 85 * 1024 * 1024) return fail('Arquivo grande demais (máximo 80 MB).', 413);
  const file = (await req.formData().catch(() => null))?.get('file');
  if (!file || typeof file === 'string' || !file.size) return fail('Nenhum arquivo recebido.');
  try {
    const url = file.type.startsWith('video/') ? await saveVideo(file) : await saveImage(file, 'blog', 1400);
    return Response.json({ url });
  } catch (e) {
    console.error('[upload]', e);
    return fail((e as Error).message?.startsWith('Envie') || (e as Error).message?.includes('MB') ? (e as Error).message : 'Não foi possível ler o arquivo.');
  }
}
