import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { brl, centsInput, dateTimeBR } from '@/lib/format';
import { BOX_COLORS, Q_TYPES, parseAnswers, summarize } from '@/lib/hypebox';
import { deleteQuestion, saveQuestion, saveTier, seedBoxDefaults } from '@/app/actions/hypebox-admin';
import { ConfirmButton } from '@/components/admin/nav';
import { Check, Input } from '@/components/admin/ui';
import { BoxPic } from '@/components/hype-box-art';

export const metadata = { title: 'Hype Box' };

type Tier = { id: number; name: string; tagline: string; description: string; includes: string; color: string; image: string; weightGrams: number; position: number; active: boolean; variant: { price: number; stock: number } };
type Q = { id: number; position: number; title: string; hint: string; type: string; options: string; required: boolean; active: boolean };

function TierForm({ t, next }: { t?: Tier; next: number }) {
  return (
    <form action={saveTier}>
      <input type="hidden" name="id" value={t?.id ?? 0} />
      <div className="grid-3">
        <Input name="name" label="Nome do tamanho" defaultValue={t?.name} placeholder="ex.: Explorer" required />
        <Input name="price" label="Preço (R$)" defaultValue={centsInput(t?.variant.price)} inputMode="decimal" required />
        <Input name="stock" label="Estoque (quantas boxes dá para montar)" type="number" min={0} defaultValue={t?.variant.stock ?? 0} hint="0 = esgotada. O histórico fica em Estoque." />
        <Input name="tagline" label="Frase de destaque" defaultValue={t?.tagline} placeholder="ex.: Pra começar a explorar" />
        <Input name="includes" label="O que vem (resumo)" defaultValue={t?.includes} placeholder="ex.: cerca de 12 itens" />
        <div className="field">
          <label htmlFor={`color${t?.id ?? 'n'}`}>Cor da caixa</label>
          <select id={`color${t?.id ?? 'n'}`} name="color" defaultValue={t?.color ?? 'sun'}>{Object.entries(BOX_COLORS).map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}</select>
        </div>
        <Input name="weightGrams" label="Peso da box pronta (g)" type="number" min={100} defaultValue={t?.weightGrams ?? 1500} hint="Usado no cálculo do frete." />
        <Input name="position" label="Ordem na página" type="number" min={0} defaultValue={t?.position ?? next} />
      </div>
      <div className="field">
        <label htmlFor={`desc${t?.id ?? 'n'}`}>Descrição (aparece no cartão)</label>
        <textarea id={`desc${t?.id ?? 'n'}`} name="description" rows={3} maxLength={400} defaultValue={t?.description} />
      </div>
      <div className="field">
        <label htmlFor={`img${t?.id ?? 'n'}`}>Imagem da box (opcional)</label>
        {t?.image && <img src={t.image} alt="" className="hbadm-pic" />}
        <input id={`img${t?.id ?? 'n'}`} type="file" name="image" accept="image/*" />
        <small className="muted">Imagem horizontal (proporção 3:2, ex.: 1536×1024). É a que aparece na página da Hype Box, no carrinho e no pedido. Sem imagem, aparece o desenho padrão da caixa, na cor escolhida.</small>
      </div>
      <Check name="blackBg" label="A imagem enviada tem fundo preto: deixar o fundo transparente" />
      {t?.image && <Check name="removeImage" label="Remover a imagem atual (voltar ao desenho padrão)" />}
      <Check name="active" label="Vender este tamanho" defaultChecked={t?.active ?? true} />
      <button className="btn btn-sm btn-red">{t ? 'Salvar tamanho' : 'Adicionar tamanho'}</button>
    </form>
  );
}

function QuestionForm({ q, next }: { q?: Q; next: number }) {
  return (
    <form action={saveQuestion}>
      <input type="hidden" name="id" value={q?.id ?? 0} />
      <Input name="title" label="Pergunta" defaultValue={q?.title} placeholder="ex.: Quais bebidas você quer provar?" required />
      <div className="grid-3">
        <div className="field">
          <label htmlFor={`type${q?.id ?? 'n'}`}>Tipo de resposta</label>
          <select id={`type${q?.id ?? 'n'}`} name="type" defaultValue={q?.type ?? 'single'}>{Object.entries(Q_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </div>
        <Input name="hint" label="Dica (opcional)" defaultValue={q?.hint} placeholder="ex.: Marque quantas quiser." />
        <Input name="position" label="Ordem" type="number" min={0} defaultValue={q?.position ?? next} />
      </div>
      <div className="field">
        <label htmlFor={`opt${q?.id ?? 'n'}`}>Opções (uma por linha; ignorado em “Texto livre”)</label>
        <textarea id={`opt${q?.id ?? 'n'}`} name="options" rows={5} defaultValue={q?.options} />
      </div>
      <Check name="required" label="Resposta obrigatória" defaultChecked={q?.required ?? true} />
      <Check name="active" label="Mostrar no questionário" defaultChecked={q?.active ?? true} />
      <button className="btn btn-sm btn-red">{q ? 'Salvar pergunta' : 'Adicionar pergunta'}</button>
    </form>
  );
}

export default async function Page() {
  const me = await requireAdmin();
  const admin = me.role === 'admin';
  const [tiers, questions, responses, total, inOrder] = await Promise.all([
    db.boxTier.findMany({ include: { variant: true }, orderBy: [{ position: 'asc' }, { id: 'asc' }] }),
    db.boxQuestion.findMany({ orderBy: [{ position: 'asc' }, { id: 'asc' }] }),
    db.boxResponse.findMany({ orderBy: { createdAt: 'desc' }, take: 200, include: { order: { select: { id: true, code: true, status: true } } } }),
    db.boxResponse.count(),
    db.boxResponse.count({ where: { orderId: { not: null } } }),
  ]);
  const stats = summarize(responses);
  const empty = !tiers.length && !questions.length;

  return (
    <>
      <h1>🎁 Hype Box</h1>
      <p className="alert">
        Caixa-surpresa com questionário. O cliente escolhe o tamanho, responde as perguntas e paga normalmente. Você vê o que cada pessoa gosta
        (aqui e dentro de cada pedido) para montar a box. <a href="/hype-box" target="_blank">Ver a página na loja ↗</a>
      </p>

      {empty && admin && (
        <form action={seedBoxDefaults} className="card pad adm-block">
          <h2>Comece com o modelo pronto</h2>
          <p style={{ marginBottom: 12 }}>Cria os 3 tamanhos (<strong>R$ 150, R$ 250 e R$ 400</strong>) e 11 perguntas sugeridas sobre o gosto do cliente. Tudo pode ser editado depois. Os tamanhos nascem com estoque 0: você libera a venda quando estiver pronto.</p>
          <button className="btn btn-red">Criar tamanhos e perguntas</button>
        </form>
      )}

      <section id="tamanhos" className="card pad adm-block">
        <h2>Tamanhos e preços</h2>
        <div className="hbadm-tiers">
          {tiers.map((t) => (
            <details key={t.id} className="edit" style={{ marginBottom: 12 }}>
              <summary>
                <BoxPic image={t.image} color={t.color} className="hbadm-mini" /> <strong>Hype Box {t.name}</strong> · {brl(t.variant.price)} · estoque {t.variant.stock}
                {!t.active && <span className="pill" style={{ marginLeft: 8 }}>oculta</span>}{t.variant.stock <= 0 && t.active && <span className="pill pill-pendente" style={{ marginLeft: 8 }}>esgotada</span>}
              </summary>
              {admin ? <TierForm t={t} next={tiers.length} /> : <p className="muted">Só administradores editam os tamanhos.</p>}
            </details>
          ))}
        </div>
        {admin && <details className="edit" open={!tiers.length && !empty}><summary>+ Novo tamanho</summary><TierForm next={tiers.length} /></details>}
      </section>

      <section id="perguntas" className="card pad adm-block">
        <h2>Perguntas do questionário</h2>
        <p className="muted" style={{ marginBottom: 10 }}>Perguntas genéricas e objetivas ajudam a entender o gosto de quem compra. Mudar uma pergunta não altera as respostas já recebidas.</p>
        {questions.map((q) => (
          <details key={q.id} className="edit" style={{ marginBottom: 12 }}>
            <summary>{q.position}. {q.title} <small className="muted">({Q_TYPES[q.type as keyof typeof Q_TYPES]}{q.required ? ', obrigatória' : ''})</small>{!q.active && <span className="pill" style={{ marginLeft: 8 }}>oculta</span>}</summary>
            {admin ? (
              <>
                <QuestionForm q={q} next={questions.length + 1} />
                <form action={deleteQuestion} style={{ marginTop: 10 }}><input type="hidden" name="id" value={q.id} /><ConfirmButton message="Excluir esta pergunta? As respostas antigas continuam salvas.">Excluir pergunta</ConfirmButton></form>
              </>
            ) : <p className="muted">Só administradores editam as perguntas.</p>}
          </details>
        ))}
        {admin && <details className="edit" open={!questions.length && !empty}><summary>+ Nova pergunta</summary><QuestionForm next={questions.length + 1} /></details>}
      </section>

      <section id="respostas" className="card pad adm-block">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <h2>O que o pessoal curte</h2>
          <a className="btn btn-sm btn-white" href="/admin/exportar/hypebox">Baixar respostas (CSV)</a>
        </div>
        <p className="muted" style={{ marginBottom: 14 }}>{total} {total === 1 ? 'resposta' : 'respostas'} no total, {inOrder} já viraram pedido (as demais ainda estão em carrinhos).{responses.length < total ? ` Gráficos com as ${responses.length} mais recentes.` : ''}</p>
        {!stats.length && <p className="muted">Ainda não chegou nenhuma resposta.</p>}
        <div className="hbadm-stats">
          {stats.map((s) => (
            <div key={s.title} className="hbadm-stat">
              <h3>{s.title}</h3>
              {s.type === 'text'
                ? <ul>{s.texts.map((t, i) => <li key={i}>“{t}”</li>)}</ul>
                : s.options.map((o) => (
                  <div key={o.option} className="hbadm-bar"><span>{o.option}</span><div><i style={{ width: `${Math.round((o.n / s.total) * 100)}%` }} /></div><b>{o.n}</b></div>
                ))}
            </div>
          ))}
        </div>
      </section>

      {responses.length > 0 && (
        <section className="card pad adm-block">
          <h2>Respostas recentes</h2>
          {responses.slice(0, 50).map((r) => (
            <details key={r.id} className="edit" style={{ marginBottom: 8 }}>
              <summary>
                {dateTimeBR(r.createdAt)} · Hype Box {r.tierName} ·{' '}
                {r.order ? <>pedido <Link href={`/admin/pedidos/${r.order.id}`}>{r.order.code}</Link></> : <span className="muted">só no carrinho</span>}
              </summary>
              <dl>{parseAnswers(r.answers).map((a) => <div key={a.q} style={{ marginBottom: 6 }}><dt style={{ fontWeight: 900 }}>{a.title}</dt><dd style={{ margin: 0 }}>{a.a.join(', ')}</dd></div>)}</dl>
            </details>
          ))}
        </section>
      )}
    </>
  );
}
