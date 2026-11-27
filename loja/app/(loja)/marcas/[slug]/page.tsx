import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Listing, type Search } from '@/components/listing';
import { getBrands, getCards } from '@/lib/catalog';

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Search> };
const find = async (slug: string) => (await getBrands()).find((b) => b.slug === slug);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const b = await find((await params).slug);
  return b ? { title: `${b.name} importado`, alternates: { canonical: `/marcas/${b.slug}` } } : {};
}

export default async function Page({ params, searchParams }: Props) {
  const b = await find((await params).slug);
  if (!b) notFound();
  return <Listing title={b.name} kicker="tem na Hype" cards={await getCards({ brand: b.name })} search={await searchParams} basePath={`/marcas/${b.slug}`} />;
}
