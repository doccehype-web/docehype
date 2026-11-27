import Link from 'next/link';
import type { Card } from '@/lib/catalog';
import { getSettings } from '@/lib/settings';
import { toCents } from '@/lib/format';
import { Empty, ProductGrid } from './product-card';
import { FilterDetails } from './filter-details';

export type Search = { marca?: string; min?: string; max?: string; ordem?: string; pagina?: string; disponivel?: string; q?: string };
const PER_PAGE = 24;

export async function Listing({ title, kicker, description, cards, search, basePath }:
  { title: string; kicker?: string; description?: string; cards: Card[]; search: Search; basePath: string }) {
  const s = await getSettings();
  const brands = [...new Set(cards.map((c) => c.brand).filter(Boolean))].sort();
  const min = search.min ? toCents(search.min) : 0, max = search.max ? toCents(search.max) : Infinity;
  const list = cards.filter((c) => (!search.marca || c.brand === search.marca) && c.price >= min && c.price <= max && (!search.disponivel || c.stock > 0));
  if (search.ordem === 'menor') list.sort((a, b) => a.price - b.price);
  if (search.ordem === 'maior') list.sort((a, b) => b.price - a.price);
  if (search.ordem === 'nome') list.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(search.pagina)) || 1));
  const href = (p: number) => {
    const q = new URLSearchParams(Object.entries({ ...search, pagina: p > 1 ? String(p) : '' }).filter((e): e is [string, string] => !!e[1])).toString();
    return q ? `${basePath}?${q}` : basePath;
  };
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
              <summary>🎛️ Filtrar</summary>
              {search.q && <input type="hidden" name="q" value={search.q} />}
              <h3><label htmlFor="f-ordem">Ordenar</label></h3>
              <select id="f-ordem" name="ordem" defaultValue={search.ordem ?? ''}>
                <option value="">Novidades</option><option value="menor">Menor preço</option><option value="maior">Maior preço</option><option value="nome">Nome (A-Z)</option>
              </select>
              {brands.length > 1 && (<>
                <h3><label htmlFor="f-marca">Marca</label></h3>
                <select id="f-marca" name="marca" defaultValue={search.marca ?? ''}><option value="">Todas</option>{brands.map((b) => <option key={b}>{b}</option>)}</select>
              </>)}
              <h3>Preço (R$)</h3>
              <div style={{ display: 'flex', gap: 8 }}>
                <input name="min" inputMode="decimal" placeholder="mín." aria-label="Preço mínimo" defaultValue={search.min} />
                <input name="max" inputMode="decimal" placeholder="máx." aria-label="Preço máximo" defaultValue={search.max} />
              </div>
              <label className="check" style={{ margin: '14px 0' }}><input type="checkbox" name="disponivel" value="1" defaultChecked={!!search.disponivel} /> Só disponíveis</label>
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
