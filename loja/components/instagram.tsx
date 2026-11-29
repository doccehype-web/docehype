'use client';
// Player oficial do Instagram (não exige chave de API). Como ele grava cookies de terceiros,
// só carrega sozinho com consentimento "aceitar todos"; sem isso, carrega no clique.
import { useEffect, useRef, useState } from 'react';
import { Play } from 'lucide-react';
import { instagramUrl, type Instagram } from '@/lib/embeds';
import { responsive } from '@/lib/img';

function useConsent() {
  const [all, setAll] = useState(false);
  useEffect(() => {
    const read = () => { try { setAll(localStorage.getItem('dh_consent') === 'all'); } catch { /* ignora */ } };
    read();
    window.addEventListener('dh-consent', read);
    return () => window.removeEventListener('dh-consent', read);
  }, []);
  return all;
}

export function InstagramEmbed({ post, cover, caption }: { post: Instagram; cover?: string; caption?: string }) {
  const consent = useConsent();
  const [clicked, setClicked] = useState(false);
  const show = clicked || (consent && !cover);
  const url = instagramUrl(post);
  return (
    <div className="ig-card card">
      {show ? (
        <iframe src={`${url}embed/`} title={caption || 'Publicação da Doce Hype no Instagram'} loading="lazy" allow="encrypted-media; picture-in-picture" allowFullScreen scrolling="no" />
      ) : (
        <button className={`ig-facade${cover ? ' has-cover' : ''}`} onClick={() => setClicked(true)}>
          {cover && <img {...responsive(cover, '(max-width: 760px) 50vw, 240px', [240, 360, 480])} alt="" loading="lazy" />}
          <span className="ig-play"><Play aria-hidden /></span>
          <span className="ig-label">{caption || (post.kind === 'reel' ? 'Assistir o reel' : 'Ver a publicação')}</span>
        </button>
      )}
      <a className="ig-link" href={url} target="_blank" rel="noopener">Abrir no Instagram</a>
    </div>
  );
}

export type FeedItem = Instagram & { key: string; cover: string; caption: string };

export function InstagramCarousel({ items }: { items: FeedItem[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const move = (dir: number) => {
    const el = ref.current;
    if (el) el.scrollBy({ left: dir * ((el.firstElementChild as HTMLElement | null)?.offsetWidth ?? 320) * 1.08, behavior: 'smooth' });
  };
  return (
    <div className="ig-wrap">
      <button className="ig-arrow prev" onClick={() => move(-1)} aria-label="Publicações anteriores">❮</button>
      <div className="ig-track" ref={ref}>
        {items.map((i) => <InstagramEmbed key={i.key} post={{ kind: i.kind, code: i.code }} cover={i.cover || undefined} caption={i.caption} />)}
      </div>
      <button className="ig-arrow next" onClick={() => move(1)} aria-label="Próximas publicações">❯</button>
    </div>
  );
}
