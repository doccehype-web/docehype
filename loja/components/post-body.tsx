import type { Block } from '@/lib/post-content';
import { InstagramEmbed } from './instagram';

export function PostBody({ blocks }: { blocks: Block[] }) {
  return (
    <div className="prose post-prose">
      {blocks.map((b, i) => {
        if (b.type === 'html') return <div key={i} className="prose-block" dangerouslySetInnerHTML={{ __html: b.html }} />;
        if (b.type === 'instagram') return <div key={i} className="embed-ig"><InstagramEmbed post={{ kind: b.kind, code: b.code }} /></div>;
        if (b.type === 'video') return <video key={i} className="embed-video" src={b.src} controls playsInline preload="metadata" />;
        return (
          <div key={i} className={`embed-yt${b.short ? ' short' : ''}`}>
            <iframe src={`https://www.youtube-nocookie.com/embed/${b.id}`} title="Vídeo do YouTube" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
          </div>
        );
      })}
    </div>
  );
}
