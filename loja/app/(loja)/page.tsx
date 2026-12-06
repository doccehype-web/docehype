import Link from 'next/link';
import { db } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { bestSellers, getBrands, getCards } from '@/lib/catalog';
import { brl } from '@/lib/format';
import { Carousel } from '@/components/carousel';
import { ProductGrid, ProductScroller } from '@/components/product-card';
import { InstagramCarousel } from '@/components/instagram';
import { instagramFeed } from '@/lib/instagram';
import { HomePromos } from '@/components/home-promos';
import { quizReady } from '@/lib/quiz';
import './promos.css';

// Depoimentos publicados no site atual da Doce Hype.
const TESTIMONIALS = [
  ['Paula Alexis Camacho Saucedo', 'Loja maravilhosa, entrega rápida, produtos originais de qualidade.'],
  ['Emily Sousa', 'Estou encantada com a qualidade do atendimento, dos produtos e da entrega, tudo impecável 😍❤️'],
  ['Laianni Gomes', 'Experiência incrível. São extremamente atenciosos, solícitos e super pacientes. Indico 100%!'],
];

export default async function Home() {
  const s = await getSettings();
  const [banners, cats, featured, virals, drinks, sold, brands, movies, quiz] = await Promise.all([
    db.banner.findMany({ where: { active: true }, orderBy: { position: 'asc' } }),
    db.category.findMany({ where: { products: { some: { active: true } } }, orderBy: { position: 'asc' } }),
    getCards({ featured: true }, 12),
    getCards({ viral: true, variants: { some: { stock: { gt: 0 } } } }, 8),
    getCards({ categories: { some: { slug: 'bebidas' } } }, 10),
    bestSellers(8),
    getBrands(2),
    db.movie.count({ where: { active: true } }).catch(() => 0), // sem as tabelas novas a página não cai
    quizReady().catch(() => false),
  ]);
  const pixMin = brl(Number(s.pixMin)).replace(',00', '');
  const insta = s.instagramOn === '1' ? await instagramFeed() : [];
  return (
    <>
      <h1 className="sr-only">Doce Hype: doces importados e virais da internet</h1>
      <section className="hero"><Carousel slides={banners} /></section>


      <div className="wrap perks">
        {[['💸', `${s.pixPercent}% off no Pix`, `em compras acima de ${pixMin}`], ['💳', `${s.installmentsFree}x sem juros`, `ou até ${s.installmentsMax}x no cartão`],
          ['🌎', 'Importados de verdade', 'sabores do mundo todo'], ['📦', 'Envio pro Brasil', 'frete calculado pelo CEP']].map(([i, t, d]) => (
          <div className="perk card" key={t}><span className="ico" aria-hidden>{i}</span><div><b>{t}</b><small>{d}</small></div></div>
        ))}
      </div>

      <section className="wrap" style={{ marginTop: 34 }}>
        <Link href="/hype-box" className="hb-promo card">
          <img src="/brand/hype-box-home.webp" alt="" className="hb-promo-art" width={1200} height={800} loading="lazy" />
          <div>
            <span className="kicker">Uma experiência Hype feita pra você!</span>
            <h2 className="title hb-promo-title">Hype Box</h2>
            <p>Descubra sabores do mundo em uma caixa personalizada com doces, snacks e bebidas importadas, cheia de novidades e surpresas! A partir de R$ 150.</p>
            <span className="btn btn-red">Personalizar minha Box →</span>
          </div>
        </Link>
      </section>

      <section className="section wrap">
        <div className="center" style={{ marginBottom: 26 }}><span className="kicker">escolha sua vontade</span><h2 className="title">O que vai hoje?</h2></div>
        <div className="cats">{cats.map((c) => <Link key={c.id} href={`/categoria/${c.slug}`} className="cat"><i aria-hidden>{c.emoji}</i>{c.name}</Link>)}</div>
      </section>

      {featured.length > 0 && (
        <section className="section band band-caramel sunrays">
          <div className="wrap">
            <div className="section-head"><div><span className="kicker">acabaram de chegar</span><h2 className="title">Nossos lançamentos</h2></div><Link className="btn btn-cream" href="/produtos">Ver tudo →</Link></div>
            <ProductScroller items={featured} s={s} />
          </div>
        </section>
      )}

      {virals.length > 0 && (
        <section className="section wrap">
          <div className="section-head"><div><span className="kicker">viu no feed? tem na Hype</span><h2 className="title title-red">Virais da internet</h2></div><Link className="btn" href="/categoria/virais-da-internet">Quero todos →</Link></div>
          <ProductGrid items={virals} s={s} />
        </section>
      )}

      {sold.length >= 4 && (
        <section className="section band band-cream"><div className="wrap"><div className="section-head"><h2 className="title">Mais vendidos</h2></div><ProductScroller items={sold} s={s} /></div></section>
      )}

      <HomePromos s={s} cinema={s.cinemaOn === '1' && movies > 0} quiz={s.quizOn === '1' && quiz} />

      {drinks.length > 0 && (
        <section className="section band band-navy sunrays">
          <div className="wrap">
            <div className="section-head"><div><span className="kicker">mata a sede de hype</span><h2 className="title">Bebidas importadas</h2></div><Link className="btn" href="/categoria/bebidas">Ver bebidas →</Link></div>
            <ProductScroller items={drinks} s={s} />
          </div>
        </section>
      )}

      <section className="section wrap center">
        <span className="kicker">as queridinhas</span>
        <h2 className="title" style={{ marginBottom: 28 }}>Nossas marcas</h2>
        <div className="brands">{brands.slice(0, 12).map((b) => <Link key={b.slug} href={`/marcas/${b.slug}`} className="brand-chip card">{b.name}</Link>)}</div>
      </section>

      <div className="checker checker-red" />
      <section className="section band-red sunrays" style={{ color: 'var(--cream)' }}>
        <div className="wrap story">
          <img className="story-logo" src="/brand/logo.png" alt="Doce Hype, com o mascote: uma barra de chocolate de óculos escuros e tênis" width={335} height={217} />
          <div>
            <h2 className="title">Nossa história</h2>
            <p style={{ margin: '18px 0', fontSize: '1.1rem', fontWeight: 700 }}>
              A Doce Hype nasceu em abril de 2025, junto com a chegada do nosso filho e a vontade de construir algo nosso. Juntamos o sonho de empreender com a paixão por doces importados para levar até você aquela sensação de provar algo pela primeira vez.
            </p>
            <Link href="/sobre" className="btn">Conhecer a história →</Link>
          </div>
        </div>
      </section>
      <div className="checker checker-red" />

      <section className="section wrap">
        <div className="center" style={{ marginBottom: 28 }}><span className="kicker">quem provou, aprovou</span><h2 className="title">Depoimentos</h2></div>
        <div className="testimonials">
          {TESTIMONIALS.map(([name, text]) => (
            <figure key={name} style={{ marginBottom: 14 }}>
              <blockquote className="bubble card"><div className="stars" aria-label="5 de 5 estrelas">★★★★★</div><p>“{text}”</p></blockquote>
              <figcaption style={{ marginTop: 22, fontWeight: 900, paddingLeft: 20 }}>{name}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      {insta.length > 0 && (<>
        <div className="checker" />
        <section className="section band-caramel sunrays">
          <div className="wrap">
            <div className="section-head">
              <div><span className="kicker" style={{ color: 'var(--ink)' }}>@{s.instagram}</span><h2 className="title">{s.instagramTitle}</h2></div>
              <a className="btn btn-cream" href={`https://instagram.com/${s.instagram}`} target="_blank" rel="noopener">Seguir a Hype →</a>
            </div>
            <InstagramCarousel items={insta} />
          </div>
        </section>
      </>)}
    </>
  );
}
