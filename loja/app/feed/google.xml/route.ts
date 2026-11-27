import { feedXml } from '@/lib/feed';

export const dynamic = 'force-dynamic';

export async function GET() {
  return new Response(await feedXml(), { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
