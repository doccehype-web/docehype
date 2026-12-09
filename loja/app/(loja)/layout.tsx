import Link from 'next/link';
import { db } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { CartButton, CartProvider } from '@/components/cart';
import { SearchBox } from '@/components/search-box';
import { LeadForm } from '@/components/forms';
import { Consent } from '@/components/tracking';
import { VisitBeacon } from '@/components/visit-beacon';
import { ExitPopup } from '@/components/exit-popup';
import { SuggestionBox } from '@/components/suggestion-box';
import { HScroll } from '@/components/hscroll';
import { quizReady } from '@/lib/quiz';

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const [s, cats, movies, quiz] = await Promise.all([getSettings(), db.category.findMany({ where: { inMenu: true }, orderBy: { position: 'asc' } }), db.movie.count({ where: { active: true } }).catch(() => 0), quizReady().catch(() => false)]); // sem as tabelas novas (antes do db push) o menu só some, a loja não cai
  const showCinema = s.cinemaOn === '1' && movies > 0, showQuiz = s.quizOn === '1' && quiz; // as abas só aparecem quando há conteúdo
  const news = s.announcementOn === '1' ? s.announcement.split('\n').map((t) => t.trim()).filter(Boolean) : [];
  const loop = news.length ? Array.from({ length: Math.ceil(8 / news.length) }, () => news).flat() : [];
  return (
    <CartProvider>
      <a href="#conteudo" className="sr-only">Pular para o conteúdo</a>
      {loop.length > 0 && (
        <div className="ticker">
          <div className="sr-only">{news.join(' · ')}</div>
          <div className="ticker-track" aria-hidden>{[...loop, ...loop].map((t, i) => <span key={i}>{t}</span>)}</div>
        </div>
      )}
      <header className="header">
        <div className="wrap header-row">
          <Link href="/" className="logo"><img src="/brand/logo.png" alt={`${s.storeName} - página inicial`} width={335} height={217} /></Link>
          <SearchBox />
          <div className="header-actions">
            <Link href="/conta" className="btn btn-cream btn-sm" aria-label="Minha conta">👤 <span className="txt">Conta</span></Link>
            <CartButton />
          </div>
        </div>
        <nav className="nav" aria-label="Categorias">
          <HScroll as="ul" variant="nav" className="wrap" label="Categorias">
            <li><Link href="/produtos">Tudo</Link></li>
            <li><Link href="/hype-box" className="nav-hot">🎁 Hype Box</Link></li>
            {cats.map((c) => <li key={c.id}><Link href={`/categoria/${c.slug}`}>{c.emoji} {c.name}</Link></li>)}
            <li><Link href="/marcas">🏷️ Marcas</Link></li>
            {showCinema && <li><Link href="/cinema">{s.cinemaMenu}</Link></li>}
            {showQuiz && <li><Link href="/quiz">{s.quizMenu}</Link></li>}
            <li><Link href="/blog">📰 Blog</Link></li>
          </HScroll>
        </nav>
      </header>

      <main id="conteudo">{children}</main>

      <section className="newsletter band band-lime">
        <div className="wrap">
          <div>
            <span className="kicker">não perde nada</span>
            <h2 className="title">Entre pro clube da Hype</h2>
            <p style={{ marginTop: 14, fontWeight: 700 }}>Doces novos, sabores importados e ofertas que você vai querer provar.</p>
          </div>
          <LeadForm />
        </div>
      </section>
      <div className="checker" />
      <footer className="footer">
        <div className="wrap footer-grid">
          <div>
            <img src="/brand/logo.png" alt={s.storeName} width={160} height={104} loading="lazy" />
            <p>Doces, snacks e bebidas importados para você experimentar o mundo sem sair de casa.</p>
          </div>
          <div>
            <h3>Departamentos</h3>
            <ul>{cats.map((c) => <li key={c.id}><Link href={`/categoria/${c.slug}`}>{c.name}</Link></li>)}</ul>
          </div>
          <div>
            <h3>Ajuda</h3>
            <ul>
              <li><Link href="/sobre">Nossa história</Link></li>
              <li><Link href="/contato">Contato</Link></li>
              <li><Link href="/politicas/faq">Perguntas frequentes</Link></li>
              <li><Link href="/politicas/trocas-e-devolucoes">Trocas e devoluções</Link></li>
              <li><Link href="/politicas/politica-de-privacidade">Política de privacidade</Link></li>
              <li><Link href="/politicas/termos-de-uso">Termos de uso</Link></li>
              <li><Link href="/rastreio">Rastrear pedido</Link></li>
              <li><Link href="/conta/pedidos">Meus pedidos</Link></li>
            </ul>
          </div>
          <div>
            <h3>Fale com a gente</h3>
            <ul>
              <li><a href={`https://wa.me/${s.whatsapp}`} target="_blank" rel="noopener">WhatsApp {s.phone}</a></li>
              <li><a href={`mailto:${s.email}`}>{s.email}</a></li>
              <li><a href={`https://instagram.com/${s.instagram}`} target="_blank" rel="noopener">Instagram @{s.instagram}</a></li>
              {s.hours && <li>{s.hours}</li>}
              <li>💳 Pix e Mercado Pago</li>
              <li>📦 Enviamos para todo o Brasil</li>
            </ul>
          </div>
        </div>
        {(s.reclameAquiUrl || s.googleReviewsUrl) && (
          <div className="wrap trust">
            <strong>Compre com confiança</strong>
            {s.reclameAquiUrl && <a href={s.reclameAquiUrl} target="_blank" rel="noopener noreferrer"><img src="/brand/reclame-aqui.svg" alt="" width={32} height={32} loading="lazy" /> <span>Veja a Doce Hype no <b>Reclame Aqui</b></span></a>}
            {s.googleReviewsUrl && <a href={s.googleReviewsUrl} target="_blank" rel="noopener noreferrer"><img src="/brand/google.svg" alt="" width={32} height={32} loading="lazy" /> <span>Nossas <b>avaliações no Google</b></span></a>}
          </div>
        )}
        <div className="wrap"><SuggestionBox /></div>
        <div className="wrap legal">
          © {new Date().getFullYear()} {s.storeName} · {s.legalName} · CNPJ {s.cnpj} · {s.address}
          <p className="credit">Criado por <a href="https://stormmidia.com.br" target="_blank" rel="noopener">Storm Mídia</a></p>
        </div>
      </footer>
      {s.popupOn === '1' && s.popupTitle && /^\d{10,15}$/.test(s.whatsapp) && (
        <ExitPopup title={s.popupTitle} text={s.popupText} button={s.popupButton || 'Falar no WhatsApp'} waMessage={s.popupWaMessage} whatsapp={s.whatsapp} coupon={s.popupCoupon} couponText={s.popupCouponText} />
      )}
      <a className="whats" href={`https://wa.me/${s.whatsapp}`} target="_blank" rel="noopener" aria-label="Falar no WhatsApp">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="#fff" aria-hidden><path d="M12 2a10 10 0 0 0-8.6 15L2 22l5.100-1.350A10 10 0 1 0 12 2Zm5.200 14.100c-.220.620-1.280 1.180-1.770 1.220-.480.050-.930.220-3.130-.650-2.650-1.040-4.320-3.750-4.450-3.920-.130-.180-1.060-1.410-1.060-2.690s.670-1.910.910-2.170c.240-.260.520-.330.700-.330h.500c.160.010.380-.060.590.450.220.530.740 1.810.810 1.940.060.130.110.280.020.460-.090.170-.130.280-.260.430l-.390.460c-.130.130-.270.270-.110.530.150.260.690 1.130 1.480 1.830 1.020.910 1.870 1.190 2.130 1.320.260.130.420.110.570-.060.150-.180.660-.770.830-1.030.170-.260.350-.220.590-.130.240.090 1.520.720 1.780.850.260.130.440.200.500.300.070.110.070.640-.150 1.260Z" /></svg>
      </a>
      <VisitBeacon />
      <Consent ids={{ clarityId: s.clarityId, metaPixelId: s.metaPixelId, gaId: s.gaId, gtmId: s.gtmId, googleAdsId: s.googleAdsId, googleAdsPurchaseLabel: s.googleAdsPurchaseLabel }} />
    </CartProvider>
  );
}
