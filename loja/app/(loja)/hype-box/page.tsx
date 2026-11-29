import type { Metadata } from 'next';
import { getBoxStorefront } from '@/lib/hypebox';
import { getSettings } from '@/lib/settings';
import { whatsappLink } from '@/lib/whatsapp';
import { brl } from '@/lib/format';
import { HypeBoxArt } from '@/components/hype-box-art';
import { HypeBoxBuilder } from '@/components/hype-box';
import './hype-box.css';

export const metadata: Metadata = {
  title: 'Hype Box: caixa-surpresa de doces importados',
  description: 'Responda um questionário rápido e receba uma caixa-surpresa de doces, snacks e bebidas importados montada pro seu gosto. A partir de R$ 150.',
  alternates: { canonical: '/hype-box' },
};

const STEPS = [
  ['1', 'Escolha o tamanho', 'Explorer, Maníaco ou Lendária: quanto mais cara, mais itens e mais raridades.'],
  ['2', 'Conte o que você curte', 'Um questionário rápido sobre doces, bebidas, países e o que você não gosta.'],
  ['3', 'Receba a surpresa', 'A gente monta a sua box com base nas respostas. Você só descobre abrindo!'],
];
const FAQ = [
  ['Posso escolher os itens da box?', 'Não: é uma caixa-surpresa! Mas o questionário serve justamente pra gente acertar no seu gosto e evitar o que você não curte.'],
  ['E se eu tiver alergia ou restrição?', 'Conte no questionário. Ela fica registrada no seu pedido e a gente considera na hora de montar. Mesmo assim, confira sempre os rótulos dos produtos.'],
  ['Como eu pago?', 'Normalmente, no carrinho: Pix ou Mercado Pago (cartão), com frete calculado pelo CEP. A box é um produto como os outros.'],
  ['Posso comprar mais de uma box?', 'Pode! Cada box tem o próprio questionário, então você pode montar uma pra cada pessoa.'],
];

export default async function Page() {
  const [{ tiers, questions }, s] = await Promise.all([getBoxStorefront(), getSettings()]);
  const from = tiers.length ? Math.min(...tiers.map((t) => t.price)) : 0;
  return (
    <>
      <section className="hb-hero band band-caramel sunrays">
        <div className="wrap hb-hero-grid">
          <div>
            <span className="kicker">caixa-surpresa</span>
            <h1 className="title hb-title">Hype Box</h1>
            <p className="hb-lead">Você conta o que curte e a gente monta a caixa: doces, snacks e bebidas importados escolhidos pro seu gosto. O que vem dentro? <strong>É surpresa!</strong></p>
            <div className="hb-hero-cta">
              <a className="btn btn-red" href="#escolha">Escolher minha box</a>
              {from > 0 && <span className="hb-from">a partir de <strong>{brl(from)}</strong></span>}
            </div>
          </div>
          <div className="hb-hero-art">
            <img src="/brand/hype-box-home.webp" alt="O mascote da Doce Hype empurrando uma Hype Box, a caixa-surpresa" width={1200} height={800} className="hb-hero-img" fetchPriority="high" />
            <span className="burst hb-burst" aria-hidden>Surpresa<br />garantida!</span>
          </div>
        </div>
      </section>
      <div className="checker" />

      <section className="section">
        <div className="wrap">
          <h2 className="title title-red center" style={{ marginBottom: 40 }}>Como funciona</h2>
          <ol className="hb-steps">
            {STEPS.map(([n, t, d]) => <li key={n} className="card"><b>{n}</b><h3>{t}</h3><p>{d}</p></li>)}
          </ol>
        </div>
      </section>

      <section id="escolha" className="section hb-choose band band-cream">
        <div className="wrap">
          <h2 className="title title-red center">Escolha o tamanho da sua box</h2>
          {tiers.length ? (
            <HypeBoxBuilder tiers={tiers} questions={questions} />
          ) : (
            <div className="empty card" style={{ marginTop: 24 }}>
              <HypeBoxArt color="sun" className="hb-tier-art" />
              <h2>As caixas estão sendo preparadas</h2>
              <p style={{ margin: '10px 0 18px' }}>Em breve você monta a sua por aqui. Quer ser avisado?</p>
              <a className="btn btn-wa" target="_blank" rel="noopener noreferrer" href={whatsappLink(s.whatsapp, 'Oi! Quero ser avisado quando a Hype Box chegar.')}>Avise-me no WhatsApp</a>
            </div>
          )}
        </div>
      </section>

      <section className="section">
        <div className="wrap hb-faq">
          <h2 className="title title-red center" style={{ marginBottom: 22 }}>Dúvidas</h2>
          {FAQ.map(([q, a]) => <details key={q} className="card"><summary>{q}</summary><p>{a}</p></details>)}
        </div>
      </section>
    </>
  );
}
