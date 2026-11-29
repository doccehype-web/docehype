import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { kindLabel } from '@/lib/cinema';
import { responsive } from '@/lib/img';
import './cinema.css';

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings();
  return { title: s.cinemaTitle, description: s.cinemaIntro.slice(0, 160), alternates: { canonical: '/cinema' } };
}

export default async function Page() {
  const s = await getSettings();
  const movies = s.cinemaOn === '1' ? await db.movie.findMany({ where: { active: true }, orderBy: [{ position: 'asc' }, { id: 'asc' }], include: { _count: { select: { scenes: true } } } }) : [];
  if (!movies.length) notFound();
  return (
    <>
      <div className="page-hero band band-caramel sunrays">
        <div className="wrap"><span className="kicker">direto das telas</span><h1 className="title">{s.cinemaTitle}</h1>{s.cinemaIntro && <p style={{ maxWidth: 640, margin: '12px auto 0', fontWeight: 700 }}>{s.cinemaIntro}</p>}</div>
      </div>
      <div className="checker" />
      <div className="wrap section">
        <div className="cin-grid">
          {movies.map((m) => (
            <Link key={m.id} href={`/cinema/${m.slug}`} className="cin-card card">
              {m.cover ? <img {...responsive(m.cover, '(max-width:760px) 45vw, 220px', [240, 360, 480])} alt={`Capa de ${m.title}`} loading="lazy" /> : <span className="cin-noimg" aria-hidden>🎬</span>}
              <div><h2>{m.title}</h2><small>{kindLabel(m.kind)}{m.year ? ` · ${m.year}` : ''}{m._count.scenes ? ` · ${m._count.scenes} cena${m._count.scenes > 1 ? 's' : ''}` : ''}</small></div>
            </Link>
          ))}
        </div>
      </div>
    </>
  );
}
