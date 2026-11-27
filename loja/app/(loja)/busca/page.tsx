import type { Metadata } from 'next';
import { Listing, type Search } from '@/components/listing';
import { searchCards } from '@/lib/catalog';

export const metadata: Metadata = { title: 'Busca', robots: { index: false } };

export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const search = await searchParams;
  const q = String(search.q ?? '').slice(0, 80);
  return <Listing title={q ? `“${q}”` : 'Busca'} kicker="você procurou" cards={await searchCards(q)} search={{ ...search, q }} basePath="/busca" />;
}
