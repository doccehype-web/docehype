import Link from 'next/link';
import { dateBR } from '@/lib/format';

type P = { slug: string; title: string; excerpt: string; cover: string; category: string; publishedAt: Date | null };

export function PostCard({ p, featured }: { p: P; featured?: boolean }) {
  return (
    <Link href={`/blog/${p.slug}`} className={`post-card card${featured ? ' featured' : ''}`}>
      <img src={p.cover || '/media/banners/ofertas.webp'} alt="" width={1200} height={675} loading={featured ? 'eager' : 'lazy'} />
      <div className="pad">
        {p.category && <span className="pill">{p.category}</span>}
        <h2>{p.title}</h2>
        <p>{p.excerpt}</p>
        {p.publishedAt && <small className="muted">{dateBR(p.publishedAt)}</small>}
      </div>
    </Link>
  );
}
