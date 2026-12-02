import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { getAdmin } from '@/lib/auth';

export const dynamic = 'force-dynamic';

/** Manual do painel (FAQ com prints). Só quem está logado no painel acessa. */
export async function GET() {
  const me = await getAdmin();
  if (!me) return new Response('Não autorizado', { status: 401 });
  const html = await readFile(path.join(process.cwd(), 'content', 'faq-painel.html'));
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, max-age=300' } });
}
