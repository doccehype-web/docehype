// Refaz as capas dos posts Monster Mega 710 ml, Jelly Belly BeanBoozled e Chicken Bite (produto inteiro, centralizado)
// e aponta os posts para os arquivos novos. O arquivo ganha o sufixo "-v2" de propósito: a loja entrega as imagens com
// cache de 1 ano, então só trocar o conteúdo do arquivo antigo não mudaria nada para quem já visitou o blog.
// Só mexe em post cuja capa ainda é a padrão: se alguém trocou a capa pelo painel, ela é mantida.
//   node scripts/refazer-capas-blog.mjs          mostra o que faria
//   node scripts/refazer-capas-blog.mjs --apply  grava
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';
import { ensureDb } from './db.mjs';
import { makeCover, coverSlugs, coverCrop } from './seed-blog.mjs';

const apply = process.argv.includes('--apply');
const app = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const repo = path.join(app, '..');
const dir = path.join(repo, 'dados', 'blog');
const ONLY = ['monster-mega-710ml', 'jelly-belly-bean-boozled', 'chicken-bite'];
const outDir = path.join(app, 'public', 'uploads', 'blog');
fs.mkdirSync(outDir, { recursive: true });

const stop = await ensureDb();
const db = new PrismaClient();
try {
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort()) {
    const raw = fs.readFileSync(path.join(dir, file), 'utf8').replace(/\r/g, '');
    const meta = Object.fromEntries(raw.slice(0, raw.indexOf('\n---\n')).split('\n').map((l) => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()]));
    if (!ONLY.some((x) => meta.slug.includes(x))) continue;
    const novo = `capa-${meta.slug}-v2.webp`, antigo = `/media/blog/capa-${meta.slug}.webp`;
    const post = await db.post.findUnique({ where: { slug: meta.slug } });
    if (!post) { console.log(`? ${meta.slug}: post não existe neste banco, pulado`); continue; }
    if (post.cover && post.cover !== antigo && post.cover !== `/media/blog/${novo}`) { console.log(`= ${meta.slug}: capa trocada pelo painel, mantida`); continue; }
    console.log(`${apply ? '✔' : '→'} ${meta.slug}: ${novo}`);
    if (!apply) continue;
    await makeCover(coverSlugs(meta), meta.color, path.join(repo, 'assets', 'produtos'), path.join(outDir, novo), { crop: coverCrop(meta) });
    await db.post.update({ where: { id: post.id }, data: { cover: `/media/blog/${novo}` } });
  }
  if (!apply) console.log('\nSimulação. Use --apply para gravar.');
} finally {
  await db.$disconnect();
  await stop();
}
