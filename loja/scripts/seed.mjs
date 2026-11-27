// Importa o catálogo (planilha Nuvemshop + fotos), banners, páginas e configurações.
// Só preenche o que ainda não existe: rodar de novo NÃO apaga pedidos nem edições do painel.
import { PrismaClient } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { ensureDb } from './db.mjs';
import { hashPassword } from '../lib/password.mjs';
import { cutoutCatalogPhoto } from '../lib/cutout.mjs';
import { seedBlog } from './seed-blog.mjs';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repo = path.resolve(app, '..');
const json = (f) => JSON.parse(fs.readFileSync(path.join(repo, 'dados', f), 'utf8'));

const stop = await ensureDb();
const db = new PrismaClient();

const rows = json('produtos-nuvemshop.json');
const site = new Map(json('produtos-site-atual.json').map((p) => [p.slug, p]));
const copy = new Map(fs.readFileSync(path.join(repo, 'dados', 'descricoes-novas.txt'), 'utf8').split(/\r?\n/).filter(Boolean)
  .map((l) => { const [slug, tagline, text] = l.split('|'); return [slug, { tagline, text }]; }));

// A planilha é exportada em cp1252 e os nomes de coluna têm acento: casamos por padrão.
const keys = Object.keys(rows[0]);
const key = (re) => keys.find((k) => re.test(k));
const K = {
  price: key(/^Pre.o$/), promo: key(/promocional/), desc: key(/^Descri..o$/), gtin: key(/barras/),
  seoT: key(/tulo para SEO/), seoD: key(/Descri..o para SEO/), show: key(/Exibir/),
};
const num = (v) => Number(String(v || '').replace(',', '.')) || 0;
const cents = (v) => Math.round(num(v) * 100);

const entities = { nbsp: ' ', amp: '&', quot: '"', lt: '<', gt: '>' };
const clean = (s) => s.replace(/<[^>]+>/g, ' ').replace(/&(\w+);/g, (m, e) => entities[e] ?? m).replace(/\s+/g, ' ').trim();

/** Aproveita da descrição antiga só a ficha factual (origem, peso...). */
function facts(html) {
  const i = html.search(/detalhes\s+do\s+produto/i);
  if (i < 0) return [];
  return [...html.slice(i).matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map((m) => clean(m[1]))
    .filter((t) => /^(marca|origem|quantidade|peso|volume|conte[úu]do|sabor)[^:]{0,25}:/i.test(t))
    .map((t) => { const [k, ...v] = t.split(':'); const val = v.join(':').trim(); return `- **${k.charAt(0).toUpperCase() + k.slice(1).toLowerCase()}:** ${val.charAt(0).toUpperCase() + val.slice(1)}`; })
    .slice(0, 6);
}

const CATS = [
  ['virais-da-internet', 'Virais da Internet', '🔥', 'Os doces que bombaram nas redes.'],
  ['chocolates', 'Chocolates', '🍫', 'Chocolates importados dos queridinhos do mundo.'],
  ['doces', 'Doces e Balas', '🍭', 'Gomas, balas explosivas, azedinhas e muito mais.'],
  ['biscoitos', 'Biscoitos', '🍪', 'Biscoitos e wafers de fora.'],
  ['snacks', 'Snacks', '🥨', 'Pop-Tarts, algas crocantes e outros petiscos.'],
  ['bebidas', 'Bebidas', '🥤', 'Refrigerantes, energéticos e cafés importados.'],
  ['refrigerantes', 'Refrigerantes', '🫧', 'Fanta, Coca-Cola e sabores que não existem aqui.', 'bebidas'],
  ['energeticos', 'Energéticos', '⚡', 'A linha Monster que você só via lá fora.', 'bebidas'],
  ['orientais', 'Orientais', '🍜', 'Direto da Coreia, do Japão e da Ásia.'],
];

function categoriesFor(slug, raw) {
  const out = new Set();
  const t = raw.toLowerCase();
  for (const [needle, cat] of [['virais', 'virais-da-internet'], ['chocolates', 'chocolates'], ['doces', 'doces'], ['biscoitos', 'biscoitos'], ['snacks', 'snacks'], ['orientais', 'orientais'], ['refrigerantes', 'refrigerantes'], ['bebidas', 'bebidas']])
    if (t.includes(needle)) out.add(cat);
  if (/^monster/.test(slug)) out.add('energeticos');
  if (/gupperz|cosmic-dust|trolli|bala-sour|pirulito/.test(slug)) out.add('doces');
  if (/gupperz|cosmic-dust|pirulito/.test(slug)) out.add('virais-da-internet');
  if (/dr-pepper|fanta|coca-cola/.test(slug)) out.add('refrigerantes');
  if (/mamadeira/.test(slug)) { out.add('bebidas'); out.add('orientais'); }
  if (/kinder-creamy|milka-choco-brownie|hype-box/.test(slug)) out.add('chocolates');
  if (/cone-ovomaltine|ovomaltine-crispy/.test(slug)) out.add('biscoitos');
  if (/marshmallow/.test(slug)) out.add('doces');
  if (out.has('refrigerantes') || out.has('energeticos')) out.add('bebidas');
  if (!out.size) out.add('doces');
  return [...out];
}

function brandFor(slug, raw) {
  const rules = [[/^monster/, 'Monster'], [/fanta/, 'Fanta'], [/coca-cola/, 'Coca-Cola'], [/reeses/, "Reese's"], [/gupperz/, 'Gupperz'],
    [/trolli/, 'Trolli'], [/ovomaltine/, 'Ovomaltine'], [/bourbon/, 'Bourbon'], [/kinder/, 'Kinder'], [/milka/, 'Milka'], [/nutella/, 'Nutella'],
    [/pepero/, 'Lotte'], [/orion|choco-pie/, 'Orion'], [/kopiko/, 'Kopiko'], [/koala/, "Koala's March"], [/feastables/, 'Feastables'], [/chapagetti/, 'Nongshim']];
  return rules.find(([re]) => re.test(slug))?.[1] ?? raw.trim();
}

const RENAME = {
  'coca-cola-plus-141rl': 'Coca-Cola Plus 500ml',
  'pirulito-musical-amos-bluebarry-eletronica-6iubc': 'Pirulito Musical Amos Blueberry (Eletrônica)',
  'dr-pepper-zero-acucar-xjyby': 'Dr Pepper Zero Açúcar',
  'monster-lewis-hamilton-zero-acucar-x0y98': 'Monster Ultra Punk Punch (Zero Açúcar)',
};
const FEATURED = ['pop-tarts-frosted-cherry-11ury', 'pop-tarts-frosted-smores-1gpwc', 'monster-java-mean-bean-51xlj', 'monster-java-loca-moca-d7w7m',
  'monster-java-irish-creme-1iwjl', 'monster-original-mega-172i0', 'gupperz-boba-tea-blast-1o3yr', 'gupperz-confetti-cake-explosion-11s2x',
  'pepero-cookies-cream-1n20p', 'fanta-berry-xyz6n', 'chicken-bite-u1dga', 'jelly-belly-been-boozled'];

const googleCat = (cats) => cats.includes('energeticos') ? 'Food, Beverages & Tobacco > Beverages > Sports & Energy Drinks'
  : cats.includes('refrigerantes') ? 'Food, Beverages & Tobacco > Beverages > Soda'
  : cats.includes('bebidas') ? 'Food, Beverages & Tobacco > Beverages'
  : cats.includes('chocolates') ? 'Food, Beverages & Tobacco > Food Items > Candy & Chocolate'
  : cats.includes('biscoitos') ? 'Food, Beverages & Tobacco > Food Items > Bakery > Cookies'
  : cats.includes('doces') ? 'Food, Beverages & Tobacco > Food Items > Candy & Chocolate'
  : 'Food, Beverages & Tobacco > Food Items';

try {
  // ---------- categorias ----------
  const catId = {};
  for (const [i, [slug, name, emoji, description, parent]] of CATS.entries()) {
    const c = await db.category.upsert({ where: { slug }, update: {}, create: { slug, name, emoji, description, position: i, inMenu: !parent, parentId: parent ? catId[parent] : null } });
    catId[slug] = c.id;
  }

  // ---------- produtos e fotos ----------
  const outDir = path.join(app, 'public', 'uploads', 'produtos');
  fs.mkdirSync(outDir, { recursive: true });
  let created = 0;
  for (const r of rows) {
    const slug = r['Identificador URL'];
    if (!slug || (await db.product.findUnique({ where: { slug } }))) continue;
    const name = RENAME[slug] ?? r.Nome.trim();
    const cats = categoriesFor(slug, r.Categorias);
    const c = copy.get(slug);
    const ficha = facts(r[K.desc] || '');
    const description = [c?.text ?? clean(r[K.desc] || ''), ficha.length ? `### Ficha do produto\n\n${ficha.join('\n')}` : '',
      cats.includes('energeticos') ? '*Bebida energética. Leia as advertências do rótulo. Não recomendada para crianças, gestantes, lactantes e pessoas sensíveis à cafeína.*' : '',
      '*Ingredientes e alergênicos: consulte a embalagem.*'].filter(Boolean).join('\n\n');
    const photos = (site.get(slug)?.images ?? []).filter((f) => fs.existsSync(path.join(repo, 'assets', 'produtos', f)));
    for (const f of photos) fs.copyFileSync(path.join(repo, 'assets', 'produtos', f), path.join(outDir, f));
    const promo = cents(r[K.promo]);
    const price = promo || cents(r[K.price]);
    const stock = Math.max(0, Math.floor(num(r.Estoque)));
    await db.product.create({
      data: {
        slug, name, brand: brandFor(slug, r.Marca || ''), tagline: c?.tagline ?? '', description,
        // sem foto = fica oculto até alguém completar no painel
        active: photos.length > 0 && !/^N/i.test(r[K.show] || ''),
        featured: FEATURED.includes(slug), viral: cats.includes('virais-da-internet'),
        seoTitle: `${name} | Doce importado na Doce Hype`.slice(0, 70),
        seoDescription: `${c?.tagline ?? name}. Compre ${name} na Doce Hype: doces importados com envio para todo o Brasil.`.slice(0, 160),
        googleCategory: googleCat(cats),
        weightGrams: Math.round(num(r['Peso (kg)']) * 1000) || 100,
        heightCm: num(r['Altura (cm)']) || 5, widthCm: num(r['Largura (cm)']) || 10, lengthCm: num(r['Comprimento (cm)']) || 15,
        categories: { connect: cats.map((s) => ({ id: catId[s] })) },
        images: { create: photos.map((f, i) => ({ url: `/media/produtos/${f}`, alt: `${name} - foto ${i + 1}`, position: i })) },
        variants: { create: { name: 'Único', sku: r.SKU || '', gtin: (r[K.gtin] || '').replace(/\D/g, ''), price, compareAt: promo ? cents(r[K.price]) : null, stock,
          movements: { create: { delta: stock, balance: stock, reason: 'Estoque inicial (Nuvemshop)' } } } },
      },
    });
    created++;
  }
  console.log(`Produtos importados: ${created}`);

  // ---------- marca ----------
  const brandOut = path.join(app, 'public', 'brand');
  fs.mkdirSync(brandOut, { recursive: true });
  const logo = path.join(repo, 'assets', 'branding', 'Logo Site.png');
  await sharp(logo).trim().png().toFile(path.join(brandOut, 'logo.png'));
  fs.copyFileSync(path.join(repo, 'assets', 'branding', 'mascote.png'), path.join(brandOut, 'mascote.png'));
  await sharp(path.join(repo, 'assets', 'branding', 'fvicon.webp')).resize(256, 256, { fit: 'contain', background: '#00000000' }).png().toFile(path.join(app, 'app', 'icon.png'));

  // ---------- banners ----------
  {
    const dir = path.join(repo, 'assets', 'banners');
    const files = fs.readdirSync(dir);
    const bannerOut = path.join(app, 'public', 'uploads', 'banners');
    fs.mkdirSync(bannerOut, { recursive: true });
    // Recorta o fundo branco da foto do produto, para ele ficar NA FRENTE da arte.
    const slotPhoto = async (slug, threshold) => {
      const src = path.join(repo, 'assets', 'produtos', `${slug}-1.webp`);
      if (!fs.existsSync(src)) return '';
      fs.writeFileSync(path.join(bannerOut, `recorte-${slug}.webp`), await cutoutCatalogPhoto(src, { threshold }));
      return `/media/banners/recorte-${slug}.webp`;
    };
    // Espaço vazio de cada arte, medido nela: centro (x, y) e tamanho máximo (w, h), em %.
    const BANNERS = [
      { find: /com ofertas/i, out: 'ofertas', title: 'Comprar aqui é mais doce', link: '/produtos', alt: 'Doce Hype: 5% de desconto no Pix em compras acima de R$150 e 3x sem juros ou até 10x no cartão' },
      { find: /onda/i, out: 'kinder', title: 'Tem Kinder na Hype', link: '/marcas/kinder', alt: 'Tem Kinder na Hype: os queridinhos chegaram', slot: { slug: 'kinder-happy-hippo-kakao-jho2z', x: 77.6, y: 48.5, w: 17, h: 29 } },
      { find: /retro/i, out: 'virais', title: 'Os virais da internet', link: '/categoria/virais-da-internet', alt: 'Os virais da internet: os doces que bombaram nas redes' },
      { find: /beber/i, out: 'bebidas', title: 'Mata a sede de Hype', link: '/categoria/bebidas', alt: 'Mata a sede de Hype: bebidas importadas', slot: { slug: 'fanta-berry-xyz6n', x: 77.8, y: 68.2, w: 15, h: 33 } },
      { find: /Noite/i, out: 'magia', title: 'A magia chegou na Hype', link: '/busca?q=harry+potter', alt: 'A magia chegou na Hype: doces mágicos importados', slot: { slug: 'feijoezinhos-harry-potter', x: 75.1, y: 54, w: 15, h: 30, threshold: 250 } },
      { find: /frango/i, out: 'chicken', title: 'Parece frango, mas é chocolate', link: '/produtos/chicken-bite-u1dga', alt: 'Chicken Bite: parece frango, mas é chocolate', slot: { slug: 'chicken-bite-u1dga', x: 82.8, y: 60.5, w: 16, h: 40 } },
    ];
    const empty = (await db.banner.count()) === 0;
    for (const [position, b] of BANNERS.entries()) {
      const image = `/media/banners/${b.out}.webp`;
      const f = files.find((n) => b.find.test(n));
      if (f && !fs.existsSync(path.join(bannerOut, `${b.out}.webp`))) await sharp(path.join(dir, f)).webp({ quality: 86 }).toFile(path.join(bannerOut, `${b.out}.webp`));
      const slot = b.slot ? { slotImage: await slotPhoto(b.slot.slug, b.slot.threshold), slotX: b.slot.x, slotY: b.slot.y, slotSize: b.slot.w, slotH: b.slot.h } : {};
      if (empty) {
        if (!f) { console.warn(`Banner não encontrado: ${b.out}`); continue; }
        await db.banner.create({ data: { title: b.title, link: b.link, alt: b.alt, image, position, ...slot } });
      } else if (b.slot) {
        // Atualiza só os encaixes automáticos da versão anterior (não mexe no que foi trocado pelo painel).
        await db.banner.updateMany({ where: { image, slotImage: { startsWith: '/media/banners/produto-' } }, data: slot });
      }
    }
  }

  // ---------- páginas ----------
  const old = json('paginas-site-atual.json');
  const tidy = (t) => t.replace(/^[•●]\s*/gm, '- ').replace(/^-\n(?=\S)/gm, '## ').replace(/^(\d+)\.\s+(.+)$/gm, '## $1. $2').replace(/^\* /gm, '- ');
  const privacyFull = tidy(old['politica-de-privacidade'] ?? '');
  const cut = privacyFull.search(/^\W*TERMOS DE USO\b.*$/m); // título em caixa alta separa os dois documentos
  const privacy = cut > 500 ? privacyFull.slice(0, cut).trim() : privacyFull;
  const terms = cut > 500 ? privacyFull.slice(cut).trim() : 'Em elaboração.';
  const pages = [
    ['sobre', 'Nossa História', old.sobre],
    ['trocas-e-devolucoes', 'Trocas e Devoluções', tidy(old['trocas-e-devolucoes'] ?? '')],
    ['politica-de-privacidade', 'Política de Privacidade', privacy],
    ['termos-de-uso', 'Termos de Uso', terms],
    ['faq', 'Perguntas Frequentes', `## Os produtos são importados?\n\nSim. Trabalhamos com doces, snacks e bebidas internacionais. A origem aparece na ficha de cada produto quando informada.\n\n## Quais as formas de pagamento?\n\nPix e cartão de crédito. No Pix há desconto a partir do valor mínimo informado no site; no cartão, parcelamento conforme as condições exibidas no checkout.\n\n## Como calculo o frete?\n\nDigite seu CEP no carrinho para ver as opções de envio, com valor e prazo.\n\n## Como acompanho meu pedido?\n\nEntre em **Minha conta → Meus pedidos**, ou use o link da confirmação.\n\n## Posso trocar ou devolver?\n\nVeja as regras em [Trocas e Devoluções](/politicas/trocas-e-devolucoes).`],
  ];
  for (const [slug, title, content] of pages) await db.page.upsert({ where: { slug }, update: {}, create: { slug, title, content: content || 'Em elaboração.' } });

  // ---------- frete (valores de exemplo) ----------
  if ((await db.shippingRate.count()) === 0)
    await db.shippingRate.createMany({ data: [
      { name: 'PAC', states: 'SP', price: 1890, extraKg: 400, days: 5 },
      { name: 'SEDEX', states: 'SP', price: 2690, extraKg: 700, days: 2 },
      { name: 'PAC', states: 'RJ,MG,ES,PR,SC,RS', price: 2490, extraKg: 600, days: 8 },
      { name: 'SEDEX', states: 'RJ,MG,ES,PR,SC,RS', price: 3990, extraKg: 1100, days: 3 },
      { name: 'PAC', states: '*', price: 3590, extraKg: 900, days: 12 },
      { name: 'SEDEX', states: '*', price: 6490, extraKg: 1800, days: 5 },
    ] });

  // Cupom divulgado no site atual. Fica INATIVO até o percentual ser confirmado no painel.
  await db.coupon.upsert({ where: { code: 'TANOHYPE' }, update: {}, create: { code: 'TANOHYPE', type: 'percent', value: 5, firstPurchase: true, active: false } });

  await seedBlog(db, { app, repo });

  // ---------- administrador ----------
  if ((await db.adminUser.count()) === 0) {
    // Em instalação local (nunca em domínio publicado) reaproveita o acesso da demonstração.
    const demoFile = path.join(repo, 'CREDENCIAIS-DEMO.md');
    const local = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(process.env.SITE_URL ?? '');
    const demo = (local || process.env.DEMO_MODE === '1') && fs.existsSync(demoFile) ? fs.readFileSync(demoFile, 'utf8') : '';
    const email = process.env.ADMIN_EMAIL || demo.match(/\| E-mail \| `([^`]+)`/)?.[1] || 'admin@docehype.local';
    const password = process.env.ADMIN_PASSWORD || demo.match(/\| Senha \| `([^`]+)`/)?.[1] || randomBytes(9).toString('base64url');
    await db.adminUser.create({ data: { name: 'Administrador', email, role: 'admin', passwordHash: hashPassword(password) } });
    fs.writeFileSync(path.join(app, 'ADMIN-LOCAL.txt'), `Painel: http://localhost:3000/admin\nE-mail: ${email}\nSenha:  ${password}\n\nTroque a senha em Usuários após o primeiro acesso. Este arquivo não vai para o Git.\n`);
    console.log('Administrador criado. Credenciais em loja/ADMIN-LOCAL.txt');
  }
} finally {
  await db.$disconnect();
  await stop();
}
