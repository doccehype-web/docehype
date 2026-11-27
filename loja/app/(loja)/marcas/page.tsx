import type { Metadata } from 'next';
import Link from 'next/link';
import { getBrands } from '@/lib/catalog';

export const metadata: Metadata = { title: 'Marcas importadas', alternates: { canonical: '/marcas' } };

export default async function Page() {
  const brands = await getBrands();
  return (
    <>
      <div className="page-hero band band-caramel sunrays"><div className="wrap"><span className="kicker">do mundo todo</span><h1 className="title">Nossas marcas</h1></div></div>
      <div className="checker" />
      <div className="wrap section brands">{brands.map((b) => <Link key={b.slug} href={`/marcas/${b.slug}`} className="brand-chip card">{b.name} <small>({b.count})</small></Link>)}</div>
    </>
  );
}
