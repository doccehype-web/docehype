// Refaz as capas do blog a partir de dados/blog/*.md (sobrescreve o arquivo).
// Uso: node scripts/regen-capas.mjs [parte-do-slug ...]   (sem argumentos refaz todas)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeCover, coverSlugs, coverCrop } from './seed-blog.mjs';

const app = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const repo = path.join(app, '..');
const dir = path.join(repo, 'dados', 'blog');
const filtros = process.argv.slice(2);
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort()) {
  const raw = fs.readFileSync(path.join(dir, file), 'utf8').replace(/\r/g, '');
  const meta = Object.fromEntries(raw.slice(0, raw.indexOf('\n---\n')).split('\n').map((l) => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()]));
  if (filtros.length && !filtros.some((x) => meta.slug.includes(x))) continue;
  const out = path.join(app, 'public', 'uploads', 'blog', `capa-${meta.slug}.webp`);
  await makeCover(coverSlugs(meta), meta.color, path.join(repo, 'assets', 'produtos'), out, { crop: coverCrop(meta) });
  console.log('capa refeita:', meta.slug);
}
