import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { getCards } from '@/lib/catalog';
import { colorOf } from '@/lib/hypebox-shared';
import { absolute } from '@/lib/seo';
import { responsive } from '@/lib/img';
import { ProductGrid } from '@/components/product-card';
import '../../quiz.css';

type Props = { params: Promise<{ token: string }> };
export const metadata: Metadata = { title: 'Seu resultado', robots: { index: false, follow: false } }; // resultado é pessoal: fora do Google

export default async function Page({ params }: Props) {
  const { token } = await params;
  if (!/^[\w-]{10,40}$/.test(token)) notFound();
  const [r, s] = await Promise.all([db.quizResult.findUnique({ where: { token }, include: { profile: { include: { products: { select: { id: true } } } } } }), getSettings()]);
  if (!r) notFound();
  const p = r.profile;
  const cards = p?.products.length ? await getCards({ id: { in: p.products.map((x) => x.id) } }) : [];
  const available = cards.filter((c) => c.stock > 0).slice(0, 8); // só o que dá para comprar agora
  const color = colorOf(p?.color ?? 'sun');
  const text = `Descobri que sou da ${r.profileName} na ${s.storeName}! Faça o quiz: ${absolute('/quiz')}`;
  return (
    <>
      <div className="page-hero band band-caramel sunrays"><div className="wrap"><span className="kicker">{r.name ? `${r.name.split(/\s+/)[0]}, você é da…` : 'você é da…'}</span><h1 className="title">{r.profileName}</h1></div></div>
      <div className="checker" />
      <div className="wrap section">
        <div className="quiz-res card">
          <div className="quiz-res-art" style={{ background: color.bg }}>
            {p?.image ? <img {...responsive(p.image, '220px', [240, 360, 480])} alt="" /> : <span aria-hidden>{p?.emoji || '🍬'}</span>}
          </div>
          <div>
            <h2 className="title">{p?.emoji} {r.profileName}</h2>
            {p?.tagline && <p className="tag-line">{p.tagline}</p>}
            <p>{p?.description || 'Obrigado por fazer o quiz da Hype!'}</p>
            <div className="quiz-share">
              <a className="btn btn-wa" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">Compartilhar no WhatsApp</a>
              <Link className="btn btn-cream" href="/quiz">Refazer o quiz</Link>
            </div>
          </div>
        </div>

        {available.length > 0 && (
          <>
            <h2 className="title title-red center" style={{ marginBottom: 8 }}>Produtos que são a sua cara!</h2>
            <p className="center" style={{ marginBottom: 24 }}>Descubra produtos que combinam com o seu HYPE ID.</p>
            <ProductGrid items={available} s={s} />
          </>
        )}
        {p && cards.length > 0 && <p className="center" style={{ marginTop: 24 }}><Link className="btn btn-red btn-lg" href={`/quiz/casa/${p.slug}`}>Explorar meu Hype</Link></p>}
        <p className="center" style={{ marginTop: 30 }}><Link className="btn" href="/produtos">Ver todos os produtos</Link></p>
      </div>
    </>
  );
}
