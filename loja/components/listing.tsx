import Link from 'next/link';
import type { Card } from '@/lib/catalog';
import { getSettings } from '@/lib/settings';
import { toCents } from '@/lib/format';
import { countryName } from '@/lib/countries';
import { Empty, ProductGrid } from './product-card';
import { FilterDetails } from './filter-details';

export type Search = {
  marca?: string; pais?: string; categoria?: string; min?: string; max?: string; ordem?: string; pagina?: string;
  disponivel?: string; promo?: string; viral?: string; nota?: string; q?: string;
};
const PER_PAGE = 24;

/** Opções de um filtro com quantos produtos cada uma tem (contados sobre a lista toda, antes de filtrar). */
function count<T>(cards: Card[], pick: (c: Card) => T[]) {
  const m = new Map<T, number>();
  for (const c of cards) for (const k of new Set(pick(c))) m.set(k, (m.get(k) ?? 0) + 1);
  return m;
}

export async function Listing({ title, kicker, description, cards, search, basePath }:
  { title: string; kicker?: string; description?: string; cards: Card[]; search: Search; basePath: string }) {
  const s = await getSettings();
  const brands = [...count(cards, (c) => (c.brand ? [c.brand] : []))].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'));
  const countries = [...count(cards, (c) => (c.country && countryName(c.country) ? [c.country] : []))].sort((a, b) => countryName(a[0]).localeCompare(countryName(b[0]), 'pt-BR'));
  const cats = new Map<string, { name: string; n: number }>();
  for (const c of cards) for (const k of c.categories) cats.set(k.slug, { name: k.name, n: (cats.get(k.slug)?.n ?? 0) + 1 });
  const categories = [...cats].sort((a, b) => a[1].name.localeCompare(b[1].name, 'pt-BR'));

  const min = search.min ? toCents(search.min) : 0, max = search.max ? toCents(search.max) : Infinity;
  const minRating = Number(search.nota) >= 1 && Number(search.nota) <= 5 ? Number(search.nota) : 0;
  const list = cards.filter((c) =>
    (!search.marca || c.brand === search.marca) && (!search.pais || c.country === search.pais) && (!search.categoria || c.categories.some((k) => k.slug === search.categoria)) &&
    c.price >= min && c.price <= max && (!search.disponivel || c.stock > 0) && (!search.promo || (c.compareAt != null && c.compareAt > c.price)) &&
    (!search.viral || c.viral) && (!minRating || (c.ratingCount > 0 && c.rating >= minRating)));
  if (search.ordem === 'menor') list.sort((a, b) => a.price - b.price);
  if (search.ordem === 'maior') list.sort((a, b) => b.price - a.price);
  if (search.ordem === 'nome') list.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  if (search.ordem === 'nota') list.sort((a, b) => b.rating - a.rating || b.ratingCount - a.ratingCount);
  if (search.ordem === 'desconto') list.sort((a, b) => (b.compareAt ? 1 - b.price / b.compareAt : 0) - (a.compareAt ? 1 - a.price / a.compareAt : 0));
  const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(search.pagina)) || 1));
  const href = (p: number) => {
    const q = new URLSearchParams(Object.entries({ ...search, pagina: p > 1 ? String(p) : '' }).filter((e): e is [string, string] => !!e[1])).toString();
    return q ? `${basePath}?${q}` : basePath;
  };
  const active = ['marca', 'pais', 'categoria', 'min', 'max', 'disponivel', 'promo', 'viral', 'nota', 'ordem'].filter((k) => search[k as keyof Search]).length;
  return (
    <>
      <div className="page-hero band band-caramel sunrays">
        <div className="wrap">
          {kicker && <span className="kicker">{kicker}</span>}
          <h1 className="title">{title}</h1>
          {description && <p style={{ fontWeight: 800, marginTop: 14 }}>{description}</p>}
        </div>
      </div>
      <div className="checker" />
      <div className="wrap listing">
        <aside>
          <form className="card pad filters" action={basePath}>
            <FilterDetails>
              <summary>🎛️ Filtrar{active > 0 && <span className="fcount">{active}</span>}</summary>
              {search.q && <input type="hidden" name="q" value={search.q} />}
              <h3><label htmlFor="f-ordem">Ordenar</label></h3>
              <select id="f-ordem" name="ordem" defaultValue={search.ordem ?? ''}>
                <option value="">Novidades</option><option value="nota">Mais bem avaliados</option><option value="desconto">Maior desconto</option>
                <option value="menor">Menor preço</option><option value="maior">Maior preço</option><option value="nome">Nome (A-Z)</option>
              </select>
              {categories.length > 1 && (<>
                <h3><label htmlFor="f-cat">Categoria</label></h3>
                <select id="f-cat" name="categoria" defaultValue={search.categoria ?? ''}><option value="">Todas</option>{categories.map(([slug, c]) => <option key={slug} value={slug}>{c.name} ({c.n})</option>)}</select>
              </>)}
              {countries.length > 1 && (<>
                <h3><label htmlFor="f-pais">País de origem</label></h3>
                <select id="f-pais" name="pais" defaultValue={search.pais ?? ''}><option value="">Todos</option>{countries.map(([code, n]) => <option key={code} value={code}>{countryName(code)} ({n})</option>)}</select>
              </>)}
              {brands.length > 1 && (<>
                <h3><label htmlFor="f-marca">Marca</label></h3>
                <select id="f-marca" name="marca" defaultValue={search.marca ?? ''}><option value="">Todas</option>{brands.map(([b, n]) => <option key={b} value={b}>{b} ({n})</option>)}</select>
              </>)}
              <h3>Preço (R$)</h3>
              <div style={{ display: 'flex', gap: 8 }}>
                <input name="min" inputMode="decimal" placeholder="mín." aria-label="Preço mínimo" defaultValue={search.min} />
                <input name="max" inputMode="decimal" placeholder="máx." aria-label="Preço máximo" defaultValue={search.max} />
              </div>
              <h3><label htmlFor="f-nota">Avaliação</label></h3>
              <select id="f-nota" name="nota" defaultValue={search.nota ?? ''}><option value="">Qualquer</option><option value="4">★★★★ ou mais</option><option value="3">★★★ ou mais</option></select>
              <div className="fchecks">
                <label className="check"><input type="checkbox" name="disponivel" value="1" defaultChecked={!!search.disponivel} /> Só disponíveis</label>
                <label className="check"><input type="checkbox" name="promo" value="1" defaultChecked={!!search.promo} /> Em promoção</label>
                <label className="check"><input type="checkbox" name="viral" value="1" defaultChecked={!!search.viral} /> 🔥 Virais da internet</label>
              </div>
              <button className="btn btn-red btn-block btn-sm">Aplicar</button>
              <p className="center" style={{ marginTop: 10 }}><Link href={search.q ? `${basePath}?q=${encodeURIComponent(search.q)}` : basePath}>limpar filtros</Link></p>
            </FilterDetails>
          </form>
        </aside>
        <div>
          <p style={{ fontWeight: 800, marginBottom: 16 }}>{list.length} {list.length === 1 ? 'produto' : 'produtos'}</p>
          {list.length === 0
            ? <Empty title="Nada por aqui ainda"><p>Tente outro filtro ou <Link href="/produtos">veja todos os doces</Link>.</p></Empty>
            : <ProductGrid items={list.slice((page - 1) * PER_PAGE, page * PER_PAGE)} s={s} cols={3} />}
          {pages > 1 && (
            <nav className="pagination" aria-label="Páginas">
              {Array.from({ length: pages }, (_, i) => i + 1).map((p) => <Link key={p} href={href(p)} className={`btn btn-sm ${p === page ? 'btn-red' : 'btn-white'}`} aria-current={p === page ? 'page' : undefined}>{p}</Link>)}
            </nav>
          )}
        </div>
      </div>
    </>
  );
}
