import type { Metadata } from 'next';
import { Gift, MessagesSquare, Package, Zap } from 'lucide-react';
import { getBoxStorefront } from '@/lib/hypebox';
import { getSettings } from '@/lib/settings';
import { whatsappLink } from '@/lib/whatsapp';
import { brl } from '@/lib/format';
import { HypeBoxArt } from '@/components/hype-box-art';
import { HypeBoxBuilder } from '@/components/hype-box';
import { AccountGate } from '@/components/account-gate';
import { getCustomer } from '@/lib/auth';
import { profileGaps } from '@/lib/cadastro';
import './hype-box.css';

export const metadata: Metadata = {
  title: 'Hype Box: caixa-surpresa de doces importados',
  description: 'Descubra sabores do mundo em uma caixa personalizada com doces, snacks e bebidas importadas, cheia de novidades e surpresas. A partir de R$ 150.',
  alternates: { canonical: '/hype-box' },
};

const STEPS = [
  { icon: Package, title: 'Escolha sua Hype', text: 'Escolha a Hype Box que mais combina com você e embarque nessa experiência.' },
  { icon: MessagesSquare, title: 'Conte o que você curte', text: 'Compartilhe seus gostos, sabores favoritos e curiosidades. Dependendo da versão, você também poderá escolher alguns produtos.' },
  { icon: Gift, title: 'Prepare-se para a surpresa!', text: 'A gente prepara a sua box especialmente para você. Novos sabores e descobertas te esperam!' },
];
const FAQ = [
  ['Posso escolher os itens da box?', 'Depende da box. A Classic é 100% surpresa. Na Plus e na Ultra, depois do questionário você pode escolher alguns produtos (ou deixar tudo na mão da gente). O que você escolhe entra no valor da box e o restante vira surpresa montada pelo seu gosto.'],
  ['E se eu tiver alergia ou restrição?', 'Conte no questionário. Ela fica registrada no seu pedido e a gente considera na hora de montar. Mesmo assim, confira sempre os rótulos dos produtos.'],
  ['Como eu pago?', 'Normalmente, no carrinho: Pix ou Mercado Pago (cartão), com frete calculado pelo CEP. A box é um produto como os outros.'],
  ['Posso comprar mais de uma box?', 'Pode! Cada box tem o próprio questionário (e a própria escolha de produtos, nas boxes que têm), então você pode montar uma pra cada pessoa.'],
];

export default async function Page() {
  const [{ tiers, questions }, s, customer] = await Promise.all([getBoxStorefront(), getSettings(), getCustomer()]);
  const gaps = customer ? profileGaps(customer) : [];
  const gate = !customer || gaps.length ? <AccountGate voltar="/hype-box" logged={!!customer} gaps={gaps} what="montar a sua Hype Box" /> : null;
  const from = tiers.length ? Math.min(...tiers.map((t) => t.price)) : 0;
  return (
    <>
      <section className="hb-hero band band-caramel sunrays">
        <div className="wrap hb-hero-grid">
          <div>
            <span className="kicker">Uma experiência Hype feita pra você!</span>
            <h1 className="title hb-title">Hype Box</h1>
            <p className="hb-lead">Descubra sabores do mundo em uma caixa personalizada com doces, snacks e bebidas importadas, cheia de novidades e surpresas!</p>
            <div className="hb-hero-cta">
              <a className="btn btn-red" href="#escolha">Personalizar minha Box</a>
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
            {STEPS.map((s, i) => <li key={s.title} className="card"><b>{i + 1}</b><s.icon className="hb-step-ico" size={40} strokeWidth={2.4} aria-hidden /><h3>{s.title}</h3><p>{s.text}</p></li>)}
          </ol>
          <p className="hb-steps-note">Você escolhe seus gostos. A gente prepara a surpresa!</p>
        </div>
      </section>

      <section id="escolha" className="section hb-choose band band-cream">
        <div className="wrap">
          <h2 className="title title-red center">Escolha o tamanho da sua box</h2>
          {tiers.length ? (
            <HypeBoxBuilder tiers={tiers} questions={questions} gate={gate} />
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

      <section className="hb-talk-wrap">
        <div className="wrap">
          <aside className="hb-talk card" aria-label="Sobre a quantidade de itens">
            <Zap className="hb-talk-ico" size={38} strokeWidth={2.4} aria-hidden />
            <h2>Mais do que quantidade, uma experiência feita pra você!</h2>
            <p>A quantidade de itens é estimada e pode variar conforme sua personalização. Cada Hype Box é montada exclusivamente para você, buscando o equilíbrio entre quantidade, variedade e suas preferências.</p>
          </aside>
          <hr className="hb-divider" />
        </div>
      </section>

      <section className="section hb-faq-sec">
        <div className="wrap hb-faq">
          <h2 className="title title-red center" style={{ marginBottom: 22 }}>Dúvidas</h2>
          {FAQ.map(([q, a]) => <details key={q} className="card"><summary>{q}</summary><p>{a}</p></details>)}
        </div>
      </section>
    </>
  );
}
