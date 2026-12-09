import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { getCards } from '@/lib/catalog';
import { Empty, ProductGrid } from '@/components/product-card';

type Props = { params: Promise<{ slug: string }> };
const find = (slug: string) => db.quizProfile.findFirst({ where: { slug, active: true }, include: { products: { select: { id: true } } } });

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await find((await params).slug);
  return { title: p ? `Produtos da ${p.name}` : 'Casa não encontrada' };
}

/** "Explorar meu Hype": todos os produtos ligados à casa no painel (os disponíveis primeiro). */
export default async function Page({ params }: Props) {
  const [p, s] = await Promise.all([find((await params).slug), getSettings()]);
  if (!p) notFound();
  const cards = p.products.length ? await getCards({ id: { in: p.products.map((x) => x.id) } }) : [];
  return (
    <>
      <div className="page-hero band band-caramel sunrays"><div className="wrap"><span className="kicker">produtos que são a sua cara</span><h1 className="title">{p.emoji} {p.name}</h1></div></div>
      <div className="checker" />
      <div className="wrap section">
        {cards.length ? <ProductGrid items={cards} s={s} /> : <Empty title="Em breve">Estamos escolhendo os produtos desta casa.</Empty>}
        <p className="center" style={{ marginTop: 30 }}><Link className="btn" href="/produtos">Ver todos os produtos</Link></p>
      </div>
    </>
  );
}
