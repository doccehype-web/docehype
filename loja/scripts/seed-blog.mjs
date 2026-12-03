// Importa os posts de dados/blog/*.md, gera as capas e cadastra os links do Instagram.
// Só cria o que ainda não existe: edições feitas no painel são preservadas.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { cutoutCatalogPhoto } from '../lib/cutout.mjs';

const W = 1200, H = 675;

/** Fundo retrô: cor do post, raios de sol, selo claro e faixa xadrez. */
function background(color) {
  const rays = Array.from({ length: 24 }, (_, i) => {
    const a = (i * 15 * Math.PI) / 180, b = ((i * 15 + 7) * Math.PI) / 180, r = 1100;
    return `<path d="M600 330 L${600 + r * Math.cos(a)} ${330 + r * Math.sin(a)} L${600 + r * Math.cos(b)} ${330 + r * Math.sin(b)}Z" fill="#fff7e6" opacity=".11"/>`;
  }).join('');
  const checker = Array.from({ length: 100 }, (_, i) => {
    const x = Math.floor(i / 2) * 24, y = i % 2;
    return `<rect x="${x}" y="${627 + y * 24}" width="24" height="24" fill="${(Math.floor(i / 2) + y) % 2 ? '#fbeccb' : '#24130a'}"/>`;
  }).join('');
  const star = Array.from({ length: 40 }, (_, i) => {
    const a = (i * 9 * Math.PI) / 180, r = i % 2 ? 292 : 340;
    return `${600 + r * 1.55 * Math.cos(a)},${322 + r * 0.86 * Math.sin(a)}`;
  }).join(' ');
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="${color}"/>${rays}
<polygon points="${star}" fill="#fbeccb" stroke="#24130a" stroke-width="7" stroke-linejoin="round"/>${checker}<rect y="621" width="${W}" height="6" fill="#24130a"/></svg>`);
}

export async function makeCover(slugs, color, photoDir, out, { crop } = {}) {
  const photos = slugs.map((s) => path.join(photoDir, `${s}-1.webp`)).filter((f) => fs.existsSync(f)).slice(0, 4);
  const cuts = await Promise.all(photos.map((f) => cutoutCatalogPhoto(f, { crop })));
  const metas = await Promise.all(cuts.map((c) => sharp(c).metadata()));
  // Embalagens largas (ex.: Pop-Tarts) ficam melhores em grade de duas colunas.
  const grid = cuts.length === 4 && metas.every((m) => m.width / m.height > 1.5);
  const cols = grid ? 2 : Math.max(1, cuts.length);
  // Um produto só: fica grande e centralizado dentro do selo.
  const cell = grid ? 400 : cuts.length === 1 ? 560 : Math.min(330, Math.floor(880 / cols));
  const layers = [];
  for (const [i, cut] of cuts.entries()) {
    const img = await sharp(cut).resize({ width: cell - 18, height: grid ? 200 : cuts.length === 1 ? 500 : cuts.length > 2 ? 400 : 450, fit: 'inside' })
      .rotate(cuts.length === 1 ? 0 : i % 2 ? 4 : -4, { background: '#00000000' }).png().toBuffer();
    const { width, height } = await sharp(img).metadata();
    const left = Math.round(W / 2 - (cell * cols) / 2 + cell * (i % cols) + (cell - width) / 2);
    const top = Math.round((grid ? 212 + Math.floor(i / 2) * 218 : 322 + (i % 2 ? 14 : -10)) - height / 2);
    const shadow = await sharp(img).ensureAlpha().linear([0, 0, 0, 0.3], [36, 19, 10, 0]).png().toBuffer();
    layers.push({ input: shadow, left: left + 9, top: top + 12 }, { input: img, left, top });
  }
  const logo = await sharp(path.join(photoDir, '..', 'branding', 'Logo Site.png')).trim().resize({ width: 190 }).png().toBuffer();
  await sharp(background(color)).composite([...layers, { input: logo, left: 30, top: 22 }]).webp({ quality: 86 }).toFile(out);
}

/** Produtos da capa: `cover_products` (se houver) ou os produtos do post. */
export const coverSlugs = (meta) => (meta.cover_products || meta.products).split(',').map((s) => s.trim()).filter(Boolean);
/** `cover_crop: esquerda, topo, largura, altura` (frações) para fotos altas, como latas. */
export function coverCrop(meta) {
  const n = (meta.cover_crop || '').split(',').map(Number);
  return n.length === 4 && n.every(Number.isFinite) ? { left: n[0], top: n[1], width: n[2], height: n[3] } : undefined;
}

export async function seedBlog(db, { app, repo }) {
  const dir = path.join(repo, 'dados', 'blog');
  const outDir = path.join(app, 'public', 'uploads', 'blog');
  fs.mkdirSync(outDir, { recursive: true });
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort() : [];
  let created = 0;
  for (const [i, file] of files.entries()) {
    const raw = fs.readFileSync(path.join(dir, file), 'utf8').replace(/\r/g, '');
    const cut = raw.indexOf('\n---\n');
    const meta = Object.fromEntries(raw.slice(0, cut).split('\n').map((l) => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()]));
    const cover = `capa-${meta.slug}.webp`;
    if (!fs.existsSync(path.join(outDir, cover))) await makeCover(coverSlugs(meta), meta.color, path.join(repo, 'assets', 'produtos'), path.join(outDir, cover), { crop: coverCrop(meta) });
    if (await db.post.findUnique({ where: { slug: meta.slug } })) continue;
    await db.post.create({ data: {
      slug: meta.slug, title: meta.title, excerpt: meta.excerpt, content: raw.slice(cut + 5).trim(), cover: `/media/blog/${cover}`,
      category: meta.category, tags: meta.tags, seoTitle: meta.seo_title, seoDescription: meta.seo_description, ctaTitle: meta.cta,
      productSlugs: meta.products, status: 'publicado', publishedAt: new Date(Date.now() - i * 60_000),
    } });
    created++;
  }
  console.log(`Posts do blog criados: ${created}`);

  const list = path.join(repo, 'dados', 'instagram.json');
  if (fs.existsSync(list) && (await db.instagramPost.count()) === 0) {
    const urls = JSON.parse(fs.readFileSync(list, 'utf8'));
    await db.instagramPost.createMany({ data: urls.map((url, position) => ({ url, position })) });
  }
}
