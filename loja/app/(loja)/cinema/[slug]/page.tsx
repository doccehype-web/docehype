import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { getCards } from '@/lib/catalog';
import { kindLabel, videoEmbed } from '@/lib/cinema';
import { responsive } from '@/lib/img';
import { brl } from '@/lib/format';
import { ProductGrid } from '@/components/product-card';
import '../cinema.css';

type Props = { params: Promise<{ slug: string }> };
const find = (slug: string) => db.movie.findFirst({
  where: { slug, active: true },
  include: {
    scenes: { orderBy: [{ position: 'asc' }, { id: 'asc' }], include: { product: { include: { images: { orderBy: { position: 'asc' }, take: 1 }, variants: { where: { active: true }, orderBy: { position: 'asc' }, take: 1 } } } } },
    products: { select: { id: true } },
  },
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const m = await find((await params).slug);
  if (!m) return {};
  return { title: `${m.title}: os doces das cenas`, description: (m.synopsis || `Cenas de ${m.title} e os produtos que aparecem nelas.`).slice(0, 160), alternates: { canonical: `/cinema/${m.slug}` } };
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  const [m, s] = await Promise.all([find(slug), getSettings()]);
  if (!m || s.cinemaOn !== '1') notFound();
  const ids = [...new Set([...m.products.map((p) => p.id), ...m.scenes.flatMap((sc) => (sc.productId ? [sc.productId] : []))])];
  const cards = ids.length ? await getCards({ id: { in: ids } }) : [];
  return (
    <>
      <div className="page-hero band band-caramel sunrays" style={{ textAlign: 'left' }}>
        <div className="wrap">
          <p><Link href="/cinema">← {s.cinemaTitle}</Link></p>
          <div className="cin-head" style={{ marginTop: 12 }}>
            {m.cover ? <img {...responsive(m.cover, '220px', [240, 360, 480])} alt={`Capa de ${m.title}`} /> : <span className="cin-noimg card" aria-hidden>🎬</span>}
            <div>
              <span className="kicker">{kindLabel(m.kind)}</span>
              <h1 className="title">{m.title}</h1>
              {m.year && <p className="cin-meta">{m.year}</p>}
              {m.synopsis && <p style={{ fontWeight: 700, maxWidth: 640 }}>{m.synopsis}</p>}
              {m.credit && <p className="cin-credit">Crédito: {m.credit}</p>}
            </div>
          </div>
        </div>
      </div>
      <div className="checker" />

      {m.scenes.length > 0 && (
        <section className="section">
          <div className="wrap">
            <h2 className="title title-red" style={{ marginBottom: 24 }}>As cenas</h2>
            <div className="cin-scenes">
              {m.scenes.map((sc) => {
                const embed = sc.videoUrl ? videoEmbed(sc.videoUrl) : null;
                const hasMedia = !!(embed || sc.image);
                const p = sc.product;
                return (
                  <article key={sc.id} className={`cin-scene card${hasMedia ? '' : ' no-media'}`}>
                    {hasMedia && (
                      <div className="cin-media">
                        {embed && <iframe src={embed} title={`${m.title}: ${sc.title}`} loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />}
                        {sc.image && <img {...responsive(sc.image, '(max-width:760px) 92vw, 640px', [480, 640, 800, 1024])} alt={`Cena: ${sc.title}`} loading="lazy" />}
                      </div>
                    )}
                    <div>
                      <h3>{sc.title}</h3>
                      {sc.character && <p className="cin-who">{sc.character}</p>}
                      {sc.note && <p>{sc.note}</p>}
                      {p && p.active && (
                        <Link href={`/produtos/${p.slug}`} className="cin-prod">
                          <img src={p.images[0]?.url ?? '/brand/logo.png'} alt="" loading="lazy" />
                          <span><b>{p.name}</b>{p.variants[0] && <small>{brl(p.variants[0].price)} · </small>}<small>ver produto</small></span>
                        </Link>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {cards.length > 0 && (
        <section className="section" style={{ paddingTop: 0 }}>
          <div className="wrap">
            <h2 className="title title-red" style={{ marginBottom: 24 }}>Leve pra casa</h2>
            <ProductGrid items={cards} s={s} />
          </div>
        </section>
      )}
    </>
  );
}
