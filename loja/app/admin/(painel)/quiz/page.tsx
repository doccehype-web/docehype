import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { dateTimeBR } from '@/lib/format';
import { getSettings } from '@/lib/settings';
import { MAX_POINTS, QUIZ_COLORS, parseWeights, quizStats, type QuizWeights } from '@/lib/quiz';
import { BOX_COLORS, colorOf } from '@/lib/hypebox-shared';
import { deleteQuizProfile, deleteQuizQuestion, deleteQuizResult, saveQuizProfile, saveQuizQuestion, saveQuizTexts, seedQuizDefaults } from '@/app/actions/extras-admin';
import { ConfirmButton } from '@/components/admin/nav';
import { Check, Input } from '@/components/admin/ui';
import { ProductPicker } from '@/components/admin/product-picker';

import { maskPhone } from '@/lib/mask';

export const metadata = { title: 'Quiz' };

type Opt = { id: number; name: string; brand: string };
type Profile = { id: number; name: string; emoji: string; tagline: string; description: string; image: string; color: string; position: number; active: boolean; products: { id: number }[] };
type Question = { id: number; title: string; kind: string; position: number; active: boolean; answers: { id: number; text: string; emoji: string; profileId: number | null }[] };

function ProfileForm({ p, products, next }: { p?: Profile; products: Opt[]; next: number }) {
  const k = p?.id ?? 'n';
  return (
    <form action={saveQuizProfile}>
      <input type="hidden" name="id" value={p?.id ?? 0} />
      <div className="grid-3">
        <Input name="name" label="Nome da casa" defaultValue={p?.name} placeholder="ex.: Casa Cacau" required maxLength={50} />
        <Input name="emoji" label="Emoji" defaultValue={p?.emoji} maxLength={8} placeholder="🍫" />
        <Input name="position" label="Ordem (desempate)" type="number" min={0} defaultValue={p?.position ?? next} hint="Em caso de empate, vence a de menor número." />
      </div>
      <Input name="tagline" label="Frase de destaque" defaultValue={p?.tagline} maxLength={100} placeholder="ex.: Quem ama chocolate de verdade" />
      <div className="field">
        <label htmlFor={`d${k}`}>Descrição do perfil (aparece no resultado)</label>
        <textarea id={`d${k}`} name="description" rows={4} maxLength={900} defaultValue={p?.description} />
      </div>
      <div className="grid-2">
        <div className="field">
          <label htmlFor={`c${k}`}>Cor</label>
          <select id={`c${k}`} name="color" defaultValue={p?.color ?? 'sun'}>{QUIZ_COLORS.map((c) => <option key={c} value={c}>{BOX_COLORS[c]?.label ?? c}</option>)}</select>
        </div>
        <div className="field">
          <label htmlFor={`i${k}`}>Imagem da casa (opcional)</label>
          {p?.image && <img src={p.image} alt="" style={{ width: 90, display: 'block', borderRadius: 8, marginBottom: 6 }} />}
          <input id={`i${k}`} type="file" name="imageFile" accept="image/*" />
        </div>
      </div>
      {p?.image && <Check name="removeImage" label="Remover a imagem atual" />}
      <ProductPicker products={products} selected={p?.products.map((x) => x.id) ?? []} label="Produtos recomendados para esta casa" />
      <Check name="active" label="Casa ativa no quiz" defaultChecked={p?.active ?? true} />
      <button className="btn btn-sm btn-red">{p ? 'Salvar casa' : 'Adicionar casa'}</button>
    </form>
  );
}

function QuestionForm({ q, profiles, weights, next }: { q?: Question; profiles: { id: number; name: string; emoji: string }[]; weights: QuizWeights; next: number }) {
  const slots = Math.min(8, Math.max(4, (q?.answers.length ?? 0) + 1));
  return (
    <form action={saveQuizQuestion}>
      <input type="hidden" name="id" value={q?.id ?? 0} />
      <div className="grid-2">
        <Input name="title" label="Pergunta" defaultValue={q?.title} required maxLength={200} placeholder="ex.: Sexta à noite, qual é o seu plano?" />
        <Input name="position" label="Ordem" type="number" min={0} defaultValue={q?.position ?? next} />
      </div>
      <div className="field">
        <label htmlFor={`k${q?.id ?? 'n'}`}>Tipo da pergunta</label>
        <select id={`k${q?.id ?? 'n'}`} name="kind" defaultValue={q?.kind ?? 'choice'}>
          <option value="choice">Escolha uma resposta (vale pontos para as casas)</option>
          <option value="text">Resposta digitada (a pessoa escreve; não vale pontos)</option>
        </select>
      </div>
      <p className="muted" style={{ margin: '4px 0 8px', fontSize: '.88rem' }}>
        <strong>Só para o tipo “escolha”.</strong> Respostas: escreva o texto e, nas caixinhas embaixo, diga <strong>quantos pontos</strong> ela dá para <strong>cada casa</strong> (0 a {MAX_POINTS}). Uma resposta pode pontuar em várias casas
        (ex.: 1 ponto na Choco Hype, 3 na Hype Rush). Deixe 0 onde não pontua. Deixe o texto em branco nas respostas que não usar (mínimo 2).
      </p>
      {Array.from({ length: slots }, (_, i) => {
        const a = q?.answers[i];
        const row = a ? weights[String(a.id)] : undefined;
        return (
          <div key={i}>
            <div className="xadm-ans">
              <input type="hidden" name={`a${i}_id`} value={a?.id ?? 0} />
              <input name={`a${i}_emoji`} defaultValue={a?.emoji} placeholder="😋" maxLength={8} aria-label={`Emoji da resposta ${i + 1}`} />
              <input name={`a${i}_text`} defaultValue={a?.text} placeholder={`Resposta ${i + 1}`} maxLength={120} aria-label={`Texto da resposta ${i + 1}`} />
            </div>
            <div className="xadm-pts" role="group" aria-label={`Pontos da resposta ${i + 1} para cada casa`}>
              {profiles.map((p) => (
                <label key={p.id}>
                  <span>{p.emoji} {p.name}</span>
                  <input type="number" name={`a${i}_p${p.id}`} min={0} max={MAX_POINTS} defaultValue={row ? row[String(p.id)] ?? 0 : a?.profileId === p.id ? 1 : 0} aria-label={`Pontos para ${p.name}`} />
                </label>
              ))}
            </div>
          </div>
        );
      })}
      <Check name="active" label="Mostrar no quiz" defaultChecked={q?.active ?? true} />
      <button className="btn btn-sm btn-red">{q ? 'Salvar pergunta' : 'Adicionar pergunta'}</button>
    </form>
  );
}

export default async function Page() {
  await requireAdmin();
  const [profiles, questions, results, total, products, s, stats] = await Promise.all([
    db.quizProfile.findMany({ orderBy: [{ position: 'asc' }, { id: 'asc' }], include: { products: { select: { id: true } }, _count: { select: { results: true } } } }),
    db.quizQuestion.findMany({ orderBy: [{ position: 'asc' }, { id: 'asc' }], include: { answers: { orderBy: [{ position: 'asc' }, { id: 'asc' }] } } }),
    db.quizResult.findMany({ orderBy: { createdAt: 'desc' }, take: 200 }),
    db.quizResult.count(),
    db.product.findMany({ select: { id: true, name: true, brand: true }, orderBy: { name: 'asc' } }),
    getSettings(),
    quizStats(),
  ]);
  const empty = !profiles.length && !questions.length;
  const byName = profiles.map((p) => ({ name: `${p.emoji} ${p.name}`.trim(), n: p._count.results }));
  const withContact = results.filter((r) => r.email || r.phone).length;
  const weights = parseWeights(s.quizWeights);
  const bare = profiles.map((p) => ({ id: p.id, name: p.name, emoji: p.emoji }));

  return (
    <>
      <h1>⚡️ Quiz: descubra seu hype</h1>
      <p className="alert">
        A pessoa responde perguntas e cai em uma <strong>casa</strong> (um perfil de gosto). No fim vê a casa dela e os produtos que você escolheu.
        Cada resposta pode dar pontos para várias casas ao mesmo tempo; a casa com mais pontos no final vence (empate: vale a ordem das casas). As respostas de quem fez o quiz ficam aqui embaixo, para você usar como pesquisa.
        O quiz só aparece no menu com pelo menos 2 casas e 1 pergunta. <a href="/quiz" target="_blank">Ver na loja ↗</a>
      </p>

      <section id="estatistica" className="card pad adm-block">
        <h2 style={{ marginBottom: 4 }}>📊 Quantas pessoas estão em cada casa</h2>
        {!stats.total ? <p className="muted">Ainda ninguém fez o quiz. Quando fizerem, a distribuição aparece aqui.</p> : (
          <>
            <p className="muted" style={{ marginBottom: 12 }}>{stats.total} {stats.total === 1 ? 'pessoa fez' : 'pessoas fizeram'} o quiz. Cada pessoa conta uma vez, na casa em que caiu.</p>
            <div className="qstat-bar" role="img" aria-label={stats.rows.filter((r) => r.n).map((r) => `${r.name}: ${r.n} (${r.pct.toFixed(0)}%)`).join(', ')}>
              {stats.rows.filter((r) => r.n).map((r) => (
                <i key={r.key} style={{ width: `${r.pct}%`, background: r.color === 'gray' ? '#9a948a' : colorOf(r.color).bg }} title={`${r.name}: ${r.n} (${r.pct.toFixed(1)}%)`}>{r.pct >= 9 ? `${r.pct.toFixed(0)}%` : ''}</i>
              ))}
            </div>
            <div className="qstat-list">
              {stats.rows.map((r) => (
                <div key={r.key} className="qstat-row">
                  <span className="qstat-name"><b style={{ background: r.color === 'gray' ? '#9a948a' : colorOf(r.color).bg }} />{r.emoji} {r.name}</span>
                  <span className="qstat-track"><i style={{ width: `${r.pct}%`, background: r.color === 'gray' ? '#9a948a' : colorOf(r.color).bg }} /></span>
                  <span className="qstat-n"><strong>{r.n}</strong> {r.n === 1 ? 'pessoa' : 'pessoas'}</span>
                  <span className="qstat-pct">{r.pct.toFixed(1).replace('.', ',')}%</span>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {empty && (
        <form action={seedQuizDefaults} className="card pad adm-block">
          <h2>Comece com o modelo pronto</h2>
          <p style={{ marginBottom: 12 }}>Cria 4 casas (Cacau, Neon, Crocante e Gelada) e 6 perguntas de exemplo. Os nomes são originais da Doce Hype: evite usar nomes de casas ou marcas de filmes, que têm dono. Tudo pode ser editado depois.</p>
          <button className="btn btn-red">Criar casas e perguntas</button>
        </form>
      )}

      <section id="casas" className="card pad adm-block">
        <h2 style={{ marginBottom: 12 }}>Casas (perfis)</h2>
        {profiles.map((p) => (
          <details key={p.id} className="edit xadm-scene">
            <summary>{p.emoji} <strong>{p.name}</strong> · {p.products.length} produto(s) · {p._count.results} resultado(s){!p.active && ' · oculta'}</summary>
            <ProfileForm p={p} products={products} next={p.position} />
            <form action={deleteQuizProfile} style={{ marginTop: 8 }}>
              <input type="hidden" name="id" value={p.id} />
              <ConfirmButton message={`Excluir a casa "${p.name}"? As respostas ligadas a ela ficarão sem casa.`}>Excluir casa</ConfirmButton>
            </form>
          </details>
        ))}
        <details className="edit xadm-scene" open={!profiles.length && !empty}>
          <summary>+ Adicionar casa</summary>
          <ProfileForm products={products} next={profiles.length + 1} />
        </details>
      </section>

      <section id="perguntas" className="card pad adm-block">
        <h2 style={{ marginBottom: 12 }}>Perguntas ({questions.length})</h2>
        {questions.map((q) => {
          const loose = q.kind !== 'text' && q.answers.some((a) => !a.profileId && !weights[String(a.id)]);
          return (
            <details key={q.id} className="edit xadm-scene">
              <summary>{q.position}. {q.title} <small className="muted">· {q.kind === 'text' ? 'resposta digitada' : `${q.answers.length} respostas`}{!q.active && ' · oculta'}</small>{loose && <small> · ⚠ resposta sem casa</small>}</summary>
              <QuestionForm q={q} profiles={bare} weights={weights} next={q.position} />
              <form action={deleteQuizQuestion} style={{ marginTop: 8 }}>
                <input type="hidden" name="id" value={q.id} />
                <ConfirmButton message="Excluir esta pergunta e as respostas dela?">Excluir pergunta</ConfirmButton>
              </form>
            </details>
          );
        })}
        <details className="edit xadm-scene" open={!questions.length && !empty}>
          <summary>+ Adicionar pergunta</summary>
          {bare.length >= 2 ? <QuestionForm profiles={bare} weights={weights} next={questions.length + 1} /> : <p className="muted">Crie pelo menos 2 casas antes de escrever as perguntas.</p>}
        </details>
      </section>

      <section id="respostas" className="card pad adm-block">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h2>Quem respondeu ({total})</h2>
          {total > 0 && <a className="btn btn-sm btn-cream" href="/admin/exportar/quiz">Baixar planilha (CSV)</a>}
        </div>
        {total > 0 && (
          <p className="muted" style={{ marginBottom: 12 }}>
            {byName.map((b) => `${b.name}: ${b.n}`).join(' · ')} · {withContact} com contato
          </p>
        )}
        {!results.length && <p className="muted">Ninguém fez o quiz ainda.</p>}
        {results.map((r) => {
          let rows: { q: string; a: string }[] = [];
          try { rows = JSON.parse(r.answers); } catch { /* histórico ilegível */ }
          return (
            <details key={r.id} className="edit xadm-scene">
              <summary>{dateTimeBR(r.createdAt)} · <strong>{r.profileName}</strong> · {r.name || <span className="muted">anônimo</span>}{r.email && <small> · {r.email}</small>}{r.phone && <small> · <a href={`https://wa.me/55${r.phone}`} target="_blank" rel="noopener noreferrer">WhatsApp {maskPhone(r.phone)}</a></small>}</summary>
              <ul style={{ paddingLeft: 18 }}>{rows.map((x, i) => <li key={i}><strong>{x.q}</strong><br />{x.a}</li>)}</ul>
              <form action={deleteQuizResult} style={{ marginTop: 8 }}>
                <input type="hidden" name="id" value={r.id} />
                <ConfirmButton message="Apagar esta resposta?">Apagar</ConfirmButton>
              </form>
            </details>
          );
        })}
      </section>

      <form action={saveQuizTexts} className="card pad adm-block">
        <h2 style={{ marginBottom: 12 }}>Textos do quiz</h2>
        <Check name="quizOn" label="Mostrar o quiz na loja" defaultChecked={s.quizOn === '1'} />
        <div className="grid-2">
          <Input name="quizMenu" label="Nome no menu" defaultValue={s.quizMenu} maxLength={30} />
          <Input name="quizTitle" label="Título da página" defaultValue={s.quizTitle} maxLength={80} />
        </div>
        <Input name="quizKicker" label="Frase pequena acima do título" defaultValue={s.quizKicker} maxLength={60} hint="Ex.: qual o seu hype?" />
        <div className="field">
          <label htmlFor="quizIntro">Texto de apresentação</label>
          <textarea id="quizIntro" name="quizIntro" rows={3} maxLength={400} defaultValue={s.quizIntro} />
        </div>
        <Input name="quizButton" label="Texto do botão inicial" defaultValue={s.quizButton} maxLength={40} />
        <h3 style={{ margin: '18px 0 8px' }}>Banner na página inicial</h3>
        <p className="muted" style={{ marginBottom: 10 }}>Aparece na página inicial, lado a lado com o do Cinema, e leva para o quiz. Imagem recomendada: <strong>1200 × 600 px</strong> (horizontal, 2:1). Sem imagem, a loja mostra um banner desenhado. O título e a frase abaixo aparecem sobre a imagem (lado esquerdo) ou no banner desenhado.</p>
        <div className="field">
          <label htmlFor="bannerFile">Imagem do banner</label>
          {s.quizBanner && <img src={s.quizBanner} alt="" style={{ width: 260, display: 'block', borderRadius: 8, marginBottom: 6 }} />}
          <input id="bannerFile" type="file" name="bannerFile" accept="image/*" />
        </div>
        <Check name="bannerOverlay" label="Escrever o título, a frase e o botão por cima da imagem (desmarque se a imagem já tiver texto)" defaultChecked={s.quizBannerOverlay === '1'} />
        {s.quizBanner && <Check name="removeBanner" label="Remover a imagem atual (voltar ao banner desenhado)" />}
        <div className="grid-2">
          <Input name="quizBannerTitle" label="Título (aparece no banner)" defaultValue={s.quizBannerTitle} maxLength={60} />
          <Input name="quizBannerText" label="Frase (aparece no banner)" defaultValue={s.quizBannerText} maxLength={140} />
        </div>
        <button className="btn btn-sm btn-red">Salvar textos</button>
      </form>
    </>
  );
}
