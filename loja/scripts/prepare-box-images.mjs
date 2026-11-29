// Prepara as imagens da Hype Box: lê "IMG HYPE BOX/*.png" (na raiz do projeto), tira o fundo preto
// e grava WebP leve com transparência em public/brand. Rode de novo se trocar as artes:
//   node scripts/prepare-box-images.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { blackBackgroundToAlpha } from '../lib/cutout.mjs';
import sharp from 'sharp';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const from = path.resolve(app, '..', 'IMG HYPE BOX');
const to = path.join(app, 'public', 'brand');
const FILES = [
  ['IMG HOME.png', 'hype-box-home.webp'],
  ['BOX AZUL.png', 'hype-box-azul.webp'],
  ['BOX ROSA.png', 'hype-box-rosa.webp'],
  ['BOX ROXA.png', 'hype-box-roxa.webp'],
];
for (const [src, out] of FILES) {
  const file = path.join(from, src);
  if (!fs.existsSync(file)) { console.log('não achei', src); continue; }
  const buf = await blackBackgroundToAlpha(fs.readFileSync(file));
  fs.writeFileSync(path.join(to, out), buf);
  const m = await sharp(buf).metadata();
  console.log(`${src} -> public/brand/${out}  ${m.width}x${m.height}  ${(buf.length / 1024).toFixed(0)} KB`);
}
