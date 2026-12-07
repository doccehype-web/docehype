import brazil from '@svg-maps/brazil';
import { Eye, MousePointerClick, Radio, ShoppingBag, Users } from 'lucide-react';
import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { brl, dateTimeBR } from '@/lib/format';
import { Stat, Table } from '@/components/admin/ui';

export const dynamic = 'force-dynamic';

const PERIODS = [7, 30, 90];
const TZ = 'America/Sao_Paulo';
const day = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: TZ });
const br = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const num = (n: number) => n.toLocaleString('pt-BR');
const people = (n: number) => `${num(n)} ${n === 1 ? 'visitante' : 'visitantes'}`;
const pages = (n: number) => `${num(n)} ${n === 1 ? 'página' : 'páginas'}`;
const pct = (part: number, whole: number) => (whole ? `${((part / whole) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%` : '0%');
// Uma só cor, do claro ao escuro: quanto mais visitantes, mais forte o estado no mapa.
const RAMP = ['#fbe0bb', '#f2bc78', '#e09545', '#c06716', '#85430a'];
const NONE = '#f1e8d6';

type Count = { key: string; people: number; views: number };
type Col = { key: string; label: string; value: number; tip: string };

/** Carrega os números das visitas desde `since` (as datas ficam em UTC no banco). */
async function load(since: Date, weeksSince: Date) {
  const from = since.toISOString().slice(0, 23), weeks = weeksSince.toISOString().slice(0, 23);
  return Promise.all([
    db.$queryRaw<{ views: number; people: number; product: number; cart: number; checkout: number }[]>`
      SELECT count(*)::int AS views, count(DISTINCT visitor)::int AS people,
        (count(DISTINCT visitor) FILTER (WHERE path LIKE '/produtos/%' OR path = '/hype-box'))::int AS product,
        (count(DISTINCT visitor) FILTER (WHERE path = '/carrinho'))::int AS cart,
        (count(DISTINCT visitor) FILTER (WHERE path = '/checkout'))::int AS checkout
      FROM "Visit" WHERE "createdAt" >= ${from}::timestamp`,
    db.$queryRaw<Count[]>`
      SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD') AS key, count(DISTINCT visitor)::int AS people, count(*)::int AS views
      FROM "Visit" WHERE "createdAt" >= ${from}::timestamp GROUP BY 1`,
    db.$queryRaw<Count[]>`
      SELECT to_char(date_trunc('week', ("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo'), 'YYYY-MM-DD') AS key, count(DISTINCT visitor)::int AS people, count(*)::int AS views
      FROM "Visit" WHERE "createdAt" >= ${weeks}::timestamp GROUP BY 1`,
    db.$queryRaw<Count[]>`
      SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo', 'HH24') AS key, count(DISTINCT visitor)::int AS people, count(*)::int AS views
      FROM "Visit" WHERE "createdAt" >= ${from}::timestamp GROUP BY 1`,
    db.$queryRaw<Count[]>`
      SELECT region AS key, count(DISTINCT visitor)::int AS people, count(*)::int AS views
      FROM "Visit" WHERE "createdAt" >= ${from}::timestamp AND country = 'BR' GROUP BY 1 ORDER BY 2 DESC`,
    db.$queryRaw<(Count & { region: string })[]>`
      SELECT city AS key, region, count(DISTINCT visitor)::int AS people, count(*)::int AS views
      FROM "Visit" WHERE "createdAt" >= ${from}::timestamp AND city <> '' GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 12`,
    db.$queryRaw<Count[]>`
      SELECT country AS key, count(DISTINCT visitor)::int AS people, count(*)::int AS views
      FROM "Visit" WHERE "createdAt" >= ${from}::timestamp AND country NOT IN ('BR', '') GROUP BY 1 ORDER BY 2 DESC LIMIT 8`,
    db.$queryRaw<Count[]>`
      SELECT path AS key, count(DISTINCT visitor)::int AS people, count(*)::int AS views
      FROM "Visit" WHERE "createdAt" >= ${from}::timestamp GROUP BY 1 ORDER BY 3 DESC LIMIT 12`,
    db.$queryRaw<Count[]>`
      SELECT source AS key, count(DISTINCT visitor)::int AS people, count(*)::int AS views
      FROM "Visit" WHERE "createdAt" >= ${from}::timestamp AND source <> '' GROUP BY 1 ORDER BY 2 DESC LIMIT 8`,
    db.$queryRaw<Count[]>`
      SELECT device AS key, count(DISTINCT visitor)::int AS people, count(*)::int AS views
      FROM "Visit" WHERE "createdAt" >= ${from}::timestamp GROUP BY 1 ORDER BY 2 DESC`,
    db.visit.findMany({ orderBy: { createdAt: 'desc' }, take: 25 }),
    db.visit.findMany({ where: { createdAt: { gte: new Date(Date.now() - 5 * 60_000) } }, distinct: ['visitor'], select: { visitor: true } }),
  ]);
}

function Columns({ data, label }: { data: Col[]; label: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const every = Math.ceil(data.length / 10);
  return (
    <figure className="an-chart" aria-label={label}>
      <span className="an-max">{num(max)}</span>
      <div className="an-cols">
        {data.map((d, i) => (
          <div key={d.key} className="an-col" tabIndex={0} aria-label={d.tip}>
            <i style={{ height: d.value ? `${Math.max(2, (d.value / max) * 100)}%` : 0 }} />
            <span className={`an-tip${i < data.length / 3 ? ' left' : i > (data.length * 2) / 3 ? ' right' : ''}`} aria-hidden>{d.tip}</span>
          </div>
        ))}
      </div>
      <div className="an-x" aria-hidden>{data.map((d, i) => <span key={d.key}>{i % every === 0 ? <b>{d.label}</b> : null}</span>)}</div>
    </figure>
  );
}

function Rank({ rows, empty = 'Sem dados no período.' }: { rows: { key: string; label: React.ReactNode; value: number; note?: string }[]; empty?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="muted">{empty}</p>;
  return (
    <ul className="an-rank">
      {rows.map((r) => (
        <li key={r.key}>
          <div><span>{r.label}</span><b>{num(r.value)}{r.note ? <small> {r.note}</small> : null}</b></div>
          <i style={{ width: `${(r.value / max) * 100}%` }} />
        </li>
      ))}
    </ul>
  );
}

export default async function Analytics({ searchParams }: { searchParams: Promise<{ dias?: string }> }) {
  await requireAdmin();
  const asked = Number((await searchParams).dias);
  const dias = PERIODS.includes(asked) ? asked : 30;
  const today = day(new Date());
  const midnight = new Date(`${today}T00:00:00-03:00`);
  const since = new Date(midnight.getTime() - (dias - 1) * 864e5);
  // 12 semanas, cada uma começando na segunda-feira.
  const weekday = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7;
  const weeksSince = new Date(midnight.getTime() - (weekday + 11 * 7) * 864e5);

  let data: Awaited<ReturnType<typeof load>>;
  try { data = await load(since, weeksSince); } catch (e) {
    console.error('[analytics]', e);
    return (<><div className="adm-title"><h1>Analytics</h1></div><div className="card pad"><p>Não consegui ler as visitas. Se o sistema acabou de ser atualizado, rode no terminal do servidor: <code>npx prisma db push --skip-generate</code>.</p></div></>);
  }
  const [[total], daily, weekly, hourly, regions, cities, countries, paths, sources, devices, recent, online] = data;
  const [orders, items, firstVisit] = await Promise.all([
    db.order.findMany({ where: { channel: 'site', createdAt: { gte: since }, status: { not: 'cancelado' } }, select: { total: true, state: true, paymentStatus: true, createdAt: true } }),
    db.orderItem.groupBy({ by: ['name'], where: { order: { createdAt: { gte: since }, paymentStatus: 'aprovado' } }, _sum: { qty: true }, orderBy: { _sum: { qty: 'desc' } }, take: 8 }),
    db.visit.findFirst({ orderBy: { createdAt: 'asc' }, select: { createdAt: true } }),
  ]);
  const paid = orders.filter((o) => o.paymentStatus === 'aprovado');
  // Conversão e funil só comparam pedidos feitos depois que a medição começou (senão passam de 100%).
  const measuredFrom = firstVisit && firstVisit.createdAt > since ? firstVisit.createdAt : since;
  const measured = firstVisit ? orders.filter((o) => o.createdAt >= measuredFrom) : [];
  const measuredPaid = measured.filter((o) => o.paymentStatus === 'aprovado');
  const partial = measuredFrom > since;
  const todayRow = daily.find((d) => d.key === today);
  const dayKey = (start: Date, offset: number) => day(new Date(start.getTime() + offset * 864e5 + 12 * 3600_000));

  const days: Col[] = Array.from({ length: dias }, (_, i) => {
    const key = dayKey(since, i);
    const r = daily.find((d) => d.key === key);
    return { key, label: br(key), value: r?.people ?? 0, tip: `${br(key)}: ${people(r?.people ?? 0)} · ${pages(r?.views ?? 0)}` };
  });
  const weeks: Col[] = Array.from({ length: 12 }, (_, i) => {
    const key = dayKey(weeksSince, i * 7);
    const r = weekly.find((d) => d.key === key);
    return { key, label: br(key), value: r?.people ?? 0, tip: `Semana de ${br(key)}: ${people(r?.people ?? 0)} · ${pages(r?.views ?? 0)}` };
  });
  const hours: Col[] = Array.from({ length: 24 }, (_, i) => {
    const key = String(i).padStart(2, '0');
    const r = hourly.find((d) => d.key === key);
    return { key, label: `${i}h`, value: r?.people ?? 0, tip: `${i}h: ${people(r?.people ?? 0)}` };
  });

  const byUf = new Map(regions.map((r) => [r.key.toUpperCase(), r.people]));
  const maxUf = Math.max(1, ...brazil.locations.map((l) => byUf.get(l.id.toUpperCase()) ?? 0));
  const shade = (v: number) => (v ? RAMP[Math.min(RAMP.length - 1, Math.floor(Math.sqrt(v / maxUf) * RAMP.length))] : NONE);
  const ufName = (uf: string) => brazil.locations.find((l) => l.id === uf.toLowerCase())?.name ?? 'Estado não identificado';
  const stateRows = [...new Set([...byUf.keys(), ...paid.map((o) => o.state.toUpperCase())])].map((uf) => {
    const mine = paid.filter((o) => o.state.toUpperCase() === uf);
    return { uf, people: byUf.get(uf) ?? 0, orders: mine.length, revenue: mine.reduce((a, o) => a + o.total, 0) };
  }).sort((a, b) => b.people - a.people || b.revenue - a.revenue);
  const countryName = new Intl.DisplayNames(['pt-BR'], { type: 'region' });

  const funnel = [
    ['Visitaram a loja', total.people], ['Viram um produto', total.product], ['Abriram o carrinho', total.cart],
    ['Chegaram ao checkout', total.checkout], ['Fizeram pedido', measured.length], ['Pagaram', measuredPaid.length],
  ] as const;

  return (
    <>
      <div className="adm-title">
        <h1>Analytics</h1>
        <nav className="an-period" aria-label="Período">
          {PERIODS.map((p) => <Link key={p} href={`/admin/analytics?dias=${p}`} className={`btn btn-sm ${p === dias ? 'btn-red' : 'btn-white'}`} aria-current={p === dias ? 'page' : undefined}>{p} dias</Link>)}
        </nav>
      </div>

      <div className="stats">
        <Stat icon={<Radio />} label="Na loja agora" value={num(online.length)} note="últimos 5 minutos" />
        <Stat icon={<Users />} label="Visitantes hoje" value={num(todayRow?.people ?? 0)} note={`${pages(todayRow?.views ?? 0)} ${todayRow?.views === 1 ? 'vista' : 'vistas'}`} />
        <Stat icon={<Users />} label={`Visitantes em ${dias} dias`} value={num(total.people)} />
        <Stat icon={<Eye />} label="Páginas vistas" value={num(total.views)} note={total.people ? `${(total.views / total.people).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} por visitante` : undefined} />
        <Stat icon={<ShoppingBag />} label="Pedidos pagos (site)" value={num(paid.length)} note={brl(paid.reduce((a, o) => a + o.total, 0))} />
        <Stat icon={<MousePointerClick />} label="Conversão" value={pct(measuredPaid.length, total.people)} note={partial ? `pedidos pagos ÷ visitantes, desde ${br(day(measuredFrom))}` : 'pedidos pagos ÷ visitantes'} />
      </div>

      <div className="card pad">
        <h2>Visitantes por dia</h2>
        <Columns data={days} label={`Visitantes por dia nos últimos ${dias} dias`} />
      </div>
      <div className="adm-grid adm-block">
        <div className="card pad"><h2>Por semana (últimas 12)</h2><Columns data={weeks} label="Visitantes por semana" /></div>
        <div className="card pad"><h2>Horário de acesso</h2><Columns data={hours} label="Visitantes por hora do dia" /></div>
      </div>

      <div className="card pad adm-block">
        <h2>De onde acessam</h2>
        <div className="an-map">
          <div>
            <svg viewBox={brazil.viewBox} role="img" aria-label="Mapa do Brasil com visitantes por estado">
              {brazil.locations.map((l) => {
                const v = byUf.get(l.id.toUpperCase()) ?? 0;
                return <path key={l.id} d={l.path} fill={shade(v)}><title>{`${l.name}: ${people(v)}`}</title></path>;
              })}
            </svg>
            <p className="an-legend"><span>0</span><i style={{ background: NONE }} />{RAMP.map((c) => <i key={c} style={{ background: c }} />)}<span>{people(maxUf)}</span></p>
          </div>
          <Table head={['Estado', 'Visitantes', 'Pedidos pagos', 'Vendas']} empty={!stateRows.length}>
            {stateRows.slice(0, 12).map((r) => <tr key={r.uf || '-'}><td>{ufName(r.uf)}</td><td>{num(r.people)}</td><td>{num(r.orders)}</td><td>{brl(r.revenue)}</td></tr>)}
          </Table>
        </div>
      </div>
      <div className="adm-grid adm-block">
        <div className="card pad"><h2>Cidades</h2><Rank rows={cities.map((c) => ({ key: `${c.key}-${c.region}`, label: `${c.key}${c.region ? ` · ${c.region}` : ''}`, value: c.people }))} /></div>
        <div className="card pad"><h2>Fora do Brasil</h2><Rank rows={countries.map((c) => ({ key: c.key, label: countryName.of(c.key) ?? c.key, value: c.people }))} empty="Nenhum acesso de fora no período." /></div>
      </div>

      <div className="adm-grid adm-block">
        <div className="card pad">
          <h2>Funil de compra</h2>
          {partial && <p className="muted" style={{ fontSize: '.84rem', marginBottom: 10 }}>Conta a partir de {br(day(measuredFrom))}, quando a medição começou.</p>}
          <Rank rows={funnel.map(([label, value]) => ({ key: label, label, value, note: pct(value, total.people) }))} />
        </div>
        <div className="card pad">
          <h2>Origem das visitas</h2>
          <Rank rows={sources.map((s) => ({ key: s.key, label: s.key, value: s.people }))} empty="Só acessos diretos até agora." />
          <h2 style={{ marginTop: 18 }}>Aparelho</h2>
          <Rank rows={devices.map((d) => ({ key: d.key, label: d.key.charAt(0).toUpperCase() + d.key.slice(1), value: d.people, note: pct(d.people, total.people) }))} />
        </div>
      </div>
      <div className="adm-grid adm-block">
        <div className="card pad"><h2>Páginas mais vistas</h2><Rank rows={paths.map((p) => ({ key: p.key, label: p.key === '/' ? 'Página inicial' : p.key, value: p.views }))} /></div>
        <div className="card pad"><h2>Produtos mais vendidos</h2><Rank rows={items.map((i) => ({ key: i.name, label: i.name, value: i._sum.qty ?? 0, note: 'un.' }))} empty="Nenhuma venda paga no período." /></div>
      </div>

      <div className="card pad adm-block">
        <h2>Últimos acessos</h2>
        <Table head={['Quando', 'IP', 'Local', 'Página', 'Aparelho', 'Origem']} empty={!recent.length}>
          {recent.map((v) => <tr key={v.id}><td>{dateTimeBR(v.createdAt)}</td><td>{v.ip || '—'}</td><td>{[v.city, v.region, v.country !== 'BR' ? v.country : ''].filter(Boolean).join(' · ') || '—'}</td><td>{v.path}</td><td>{v.device}</td><td>{v.source || 'Direto'}</td></tr>)}
        </Table>
        <p className="muted" style={{ marginTop: 12, fontSize: '.84rem' }}>A localização vem do IP e é aproximada (redes de celular costumam aparecer em outra cidade). O IP é guardado sem o final, em respeito à LGPD. Visitas da equipe logada no painel não são contadas. A contagem de pessoas recomeça a cada mês.</p>
      </div>
    </>
  );
}
