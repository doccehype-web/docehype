import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { kindLabel } from '@/lib/cinema';
import { saveCinemaTexts } from '@/app/actions/extras-admin';
import { Check, Input, Table } from '@/components/admin/ui';

export const metadata = { title: 'Cinema' };

export default async function Page() {
  await requireAdmin();
  const [movies, s] = await Promise.all([
    db.movie.findMany({ orderBy: [{ position: 'asc' }, { id: 'asc' }], include: { _count: { select: { scenes: true, products: true } } } }),
    getSettings(),
  ]);
  return (
    <>
      <h1>🎬 Hype no Cinema</h1>
      <p className="alert">
        Aba da loja com filmes, séries e animes. Cada um tem <strong>cenas</strong> (foto e/ou vídeo do YouTube) de um personagem comendo ou bebendo,
        e os <strong>produtos</strong> que aparecem nele. A aba só aparece no menu quando há pelo menos um filme ativo. <a href="/cinema" target="_blank">Ver na loja ↗</a>
      </p>

      <div className="card pad adm-block">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h2>Filmes e séries</h2>
          <Link className="btn btn-red btn-sm" href="/admin/cinema/novo">+ Novo filme</Link>
        </div>
        <Table head={['Capa', 'Título', 'Tipo', 'Cenas', 'Produtos', 'Status', '']} empty={!movies.length}>
          {movies.map((m) => (
            <tr key={m.id}>
              <td>{m.cover ? <img src={m.cover} alt="" className="xadm-thumb" /> : <span className="muted">sem capa</span>}</td>
              <td><strong>{m.title}</strong>{m.year && <small className="muted"> ({m.year})</small>}</td>
              <td>{kindLabel(m.kind)}</td>
              <td>{m._count.scenes}</td>
              <td>{m._count.products}</td>
              <td>{m.active ? <span className="pill pill-pago">no ar</span> : <span className="pill pill-pendente">oculto</span>}</td>
              <td><Link className="btn btn-sm btn-cream" href={`/admin/cinema/${m.id}`}>Editar</Link></td>
            </tr>
          ))}
        </Table>
      </div>

      <form action={saveCinemaTexts} className="card pad adm-block">
        <h2 style={{ marginBottom: 12 }}>Textos da aba</h2>
        <Check name="cinemaOn" label="Mostrar a aba Cinema na loja" defaultChecked={s.cinemaOn === '1'} />
        <div className="grid-2">
          <Input name="cinemaMenu" label="Nome no menu" defaultValue={s.cinemaMenu} maxLength={30} hint="Pode ter emoji. Ex.: 🎬 Cinema" />
          <Input name="cinemaTitle" label="Título da página" defaultValue={s.cinemaTitle} maxLength={80} />
        </div>
        <div className="field">
          <label htmlFor="cinemaIntro">Texto de apresentação</label>
          <textarea id="cinemaIntro" name="cinemaIntro" rows={3} maxLength={400} defaultValue={s.cinemaIntro} />
        </div>
        <h3 style={{ margin: '18px 0 8px' }}>Banner na página inicial</h3>
        <p className="muted" style={{ marginBottom: 10 }}>Aparece na página inicial, lado a lado com o do quiz, e leva para a aba Cinema. Imagem recomendada: <strong>1200 × 600 px</strong> (horizontal, 2:1). Sem imagem, a loja mostra um banner desenhado. O título e a frase abaixo aparecem sobre a imagem (lado esquerdo) ou no banner desenhado.</p>
        <div className="field">
          <label htmlFor="bannerFile">Imagem do banner</label>
          {s.cinemaBanner && <img src={s.cinemaBanner} alt="" style={{ width: 260, display: 'block', borderRadius: 8, marginBottom: 6 }} />}
          <input id="bannerFile" type="file" name="bannerFile" accept="image/*" />
        </div>
        <Check name="bannerOverlay" label="Escrever o título, a frase e o botão por cima da imagem (desmarque se a imagem já tiver texto)" defaultChecked={s.cinemaBannerOverlay === '1'} />
        {s.cinemaBanner && <Check name="removeBanner" label="Remover a imagem atual (voltar ao banner desenhado)" />}
        <div className="grid-2">
          <Input name="cinemaBannerTitle" label="Título (aparece no banner)" defaultValue={s.cinemaBannerTitle} maxLength={60} />
          <Input name="cinemaBannerText" label="Frase (aparece no banner)" defaultValue={s.cinemaBannerText} maxLength={140} />
        </div>
        <button className="btn btn-sm btn-red">Salvar textos</button>
      </form>
    </>
  );
}
