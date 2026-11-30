// Dois banners lado a lado na página inicial: Cinema e Quiz. Cada um só aparece se a função estiver no ar.
// Com imagem (a padrão ou a enviada no painel), o título, a frase e o botão são escritos POR CIMA, no lado
// esquerdo (texto de verdade: nítido, editável e lido por leitores de tela). Sem imagem, um banner desenhado.
import Link from 'next/link';
import type { Settings } from '@/lib/settings';
import { responsive } from '@/lib/img';

type Item = { href: string; image: string; overlay: boolean; title: string; text: string; cta: string; kind: 'cinema' | 'quiz'; art: string };

export function HomePromos({ s, cinema, quiz }: { s: Settings; cinema: boolean; quiz: boolean }) {
  const items: Item[] = [
    ...(cinema ? [{ href: '/cinema', image: s.cinemaBanner, overlay: s.cinemaBannerOverlay === '1', title: s.cinemaBannerTitle, text: s.cinemaBannerText, cta: 'Ver os filmes →', kind: 'cinema' as const, art: '🎬 🍿' }] : []),
    ...(quiz ? [{ href: '/quiz', image: s.quizBanner, overlay: s.quizBannerOverlay === '1', title: s.quizBannerTitle, text: s.quizBannerText, cta: s.quizButton, kind: 'quiz' as const, art: '✨ 🍬' }] : []),
  ];
  if (!items.length) return null;
  return (
    <section className="wrap promos" aria-label="Novidades da Hype">
      <div className={`promos-grid${items.length === 1 ? ' one' : ''}`}>
        {items.map((it) => (
          <Link key={it.kind} href={it.href} className={`promo promo-${it.kind}${it.image ? ' has-img' : ''}`} aria-label={`${it.title}. ${it.text}`}>
            {it.image ? (
              <>
                <img {...responsive(it.image, '(max-width:760px) 92vw, 600px', [480, 640, 800, 1024, 1280])} alt="" width={1200} height={600} loading="lazy" />
                {it.overlay && (
                  <span className="promo-over">
                    <b className="title promo-title">{it.title}</b>
                    {it.text && <span className="promo-text">{it.text}</span>}
                    <span className="btn btn-sm">{it.cta}</span>
                  </span>
                )}
              </>
            ) : (
              <>
                <span className="promo-art" aria-hidden>{it.art}</span>
                <span className="promo-body">
                  <b className="title promo-title">{it.title}</b>
                  <span className="promo-text">{it.text}</span>
                  <span className="btn btn-sm">{it.cta}</span>
                </span>
              </>
            )}
          </Link>
        ))}
      </div>
    </section>
  );
}
