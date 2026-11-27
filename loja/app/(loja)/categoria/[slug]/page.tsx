import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Listing, type Search } from '@/components/listing';
import { getCards } from '@/lib/catalog';
import { db } from '@/lib/db';

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Search> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = await db.category.findUnique({ where: { slug: (await params).slug } });
  return c ? { title: `${c.name} importados`, description: c.description || undefined, alternates: { canonical: `/categoria/${c.slug}` } } : {};
}

export default async function Page({ params, searchParams }: Props) {
  const c = await db.category.findUnique({ where: { slug: (await params).slug }, include: { children: true } });
  if (!c) notFound();
  const ids = [c.id, ...c.children.map((x) => x.id)];
  const cards = await getCards({ categories: { some: { id: { in: ids } } } });
  return <Listing title={c.name} kicker={`${c.emoji} categoria`} description={c.description} cards={cards} search={await searchParams} basePath={`/categoria/${c.slug}`} />;
}
