// Coloca as imagens padrão (azul, rosa, roxa) nos tamanhos da Hype Box que ainda não têm imagem.
// Casa pelo preço: R$150 -> azul, R$250 -> rosa, R$400 -> roxa. Quem já tem imagem não é alterado.
//   node scripts/set-box-images.mjs          mostra o que faria
//   node scripts/set-box-images.mjs --apply  grava
import { PrismaClient } from '@prisma/client';
import { ensureDb } from './db.mjs';

const apply = process.argv.includes('--apply');
const BY_PRICE = { 15000: ['/brand/hype-box-azul.webp', 'blue'], 25000: ['/brand/hype-box-rosa.webp', 'pink'], 40000: ['/brand/hype-box-roxa.webp', 'grape'] };

const stop = await ensureDb();
const db = new PrismaClient();
try {
  const tiers = await db.boxTier.findMany({ include: { variant: true }, orderBy: { position: 'asc' } });
  if (!tiers.length) console.log('Nenhum tamanho cadastrado ainda.');
  for (const t of tiers) {
    const rule = BY_PRICE[t.variant.price];
    if (t.image) { console.log(`= ${t.name} (R$ ${t.variant.price / 100}): já tem imagem, mantida`); continue; }
    if (!rule) { console.log(`? ${t.name} (R$ ${t.variant.price / 100}): preço sem imagem padrão, envie pelo painel`); continue; }
    console.log(`${apply ? '✔' : '→'} ${t.name} (R$ ${t.variant.price / 100}): ${rule[0]}`);
    if (apply) await db.boxTier.update({ where: { id: t.id }, data: { image: rule[0], color: rule[1] } });
  }
  if (!apply) console.log('\nSimulação. Use --apply para gravar.');
} finally {
  await db.$disconnect();
  await stop();
}
