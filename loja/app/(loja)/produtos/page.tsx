import type { Metadata } from 'next';
import { Listing, type Search } from '@/components/listing';
import { getCards } from '@/lib/catalog';

export const metadata: Metadata = { title: 'Todos os produtos', alternates: { canonical: '/produtos' } };

export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  return <Listing title="Todos os doces" kicker="o mundo numa vitrine" cards={await getCards()} search={await searchParams} basePath="/produtos" />;
}
