// Ajusta os tamanhos da Hype Box ao novo modelo (Classic, Plus e Ultra) casando pelo preço:
//   R$150 -> Classic (100% surpresa) · R$250 -> Plus · R$400 -> Ultra.
// Só muda o nome, o "modo" (o que o cliente pode escolher depois do questionário) e a frase de apoio.
// Descrição, imagem e preço não são alterados. O que já foi personalizado no painel (nome diferente dos antigos) é mantido.
//   node scripts/set-box-modes.mjs          mostra o que faria
//   node scripts/set-box-modes.mjs --apply  grava
import { PrismaClient } from '@prisma/client';
import { ensureDb } from './db.mjs';

const apply = process.argv.includes('--apply');
const OLD = new Set(['Explorer', 'Maníaco', 'Lendária']);
const BY_PRICE = {
  15000: { name: 'Classic', mode: 'surprise', tagline: '100% surpresa' },
  25000: { name: 'Plus', mode: 'plus', tagline: 'Surpresa com alguns itens escolhidos por você' },
  40000: { name: 'Ultra', mode: 'ultra', tagline: 'Mais itens, mais escolhas, mais surpresas' },
};
const stop = await ensureDb();
const db = new PrismaClient();
try {
  const tiers = await db.boxTier.findMany({ include: { variant: true }, orderBy: { position: 'asc' } });
  if (!tiers.length) console.log('Nenhum tamanho cadastrado ainda.');
  for (const t of tiers) {
    const rule = BY_PRICE[t.variant.price];
    if (!rule) { console.log(`? ${t.name} (R$ ${t.variant.price / 100}): preço sem modelo padrão; escolha o modo no painel (Admin → Hype Box)`); continue; }
    const data = { mode: rule.mode, ...(OLD.has(t.name) ? { name: rule.name, tagline: rule.tagline } : {}) };
    console.log(`${apply ? '✔' : '→'} ${t.name} (R$ ${t.variant.price / 100}) → ${data.name ?? t.name} · modo ${rule.mode}`);
    if (apply) {
      await db.boxTier.update({ where: { id: t.id }, data });
      // O nome também fica na variante (é ele que aparece no carrinho e no pedido).
      if (data.name) await db.variant.update({ where: { id: t.variantId }, data: { name: data.name } });
    }
  }
  if (!apply) console.log('\nSimulação. Use --apply para gravar.');
} finally {
  await db.$disconnect();
  await stop();
}
