// Preenche o país (bandeira) dos produtos que ainda não têm, lendo a linha "Origem:" da descrição.
// Conservador de propósito: bandeira errada é pior que nenhuma. Só preenche quando a linha é curta
// e cita UM único país. O resto fica na lista "ficaram sem país" para você escolher no painel.
//
//   node scripts/backfill-country.mjs          mostra o que faria (não grava)
//   node scripts/backfill-country.mjs --apply  grava
import { PrismaClient } from '@prisma/client';
import fs from 'node:fs';
import { ensureDb } from './db.mjs';

const apply = process.argv.includes('--apply');
const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const regions = new Intl.DisplayNames('pt-BR', { type: 'region' });
// Só os países oficiais (a mesma lista do site, em lib/countries.ts): códigos antigos como DD
// (Alemanha Oriental) têm o mesmo nome em português e confundiriam a busca.
const listed = fs.readFileSync(new URL('../lib/countries.ts', import.meta.url), 'utf8').match(/`([A-Z ]+)`\.split/)?.[1].split(/\s+/) ?? [];
if (listed.length < 240) throw new Error('Não consegui ler a lista de países de lib/countries.ts');
const CODES = listed.map((code) => [norm(regions.of(code) ?? code), code]);
// Apelidos comuns nas descrições.
const ALIASES = [['eua', 'US'], ['estados unidos da america', 'US'], ['usa', 'US'], ['coreia', 'KR'], ['inglaterra', 'GB'], ['holanda', 'NL'], ['tchequia', 'CZ'], ['republica tcheca', 'CZ']];
const NAMES = [...CODES, ...ALIASES].sort((a, b) => b[0].length - a[0].length);

function countryOf(line) {
  let text = ` ${norm(line)} `;
  const found = new Set();
  for (const [name, code] of NAMES) {
    const re = new RegExp(`(?<![a-z])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z])`);
    if (re.test(text)) { found.add(code); text = text.replace(re, ' '); }
  }
  return found.size === 1 ? [...found][0] : null;
}

const stop = await ensureDb();
const db = new PrismaClient();
try {
  const products = await db.product.findMany({ where: { country: '' }, select: { id: true, name: true, description: true }, orderBy: { name: 'asc' } });
  const done = [], skipped = [];
  for (const p of products) {
    const line = (p.description.match(/\*\*Origem:\*\*\s*([^\n]+)/i)?.[1] ?? '').trim();
    // Frases com ressalva ("embora", "ou", "originalmente"...) e "Brasil" (os produtos são importados) ficam para revisão manual.
    const hedged = /embora|apesar|tipicamente|geralmente|frequentemente|originalmente|\bou\b/i.test(line);
    const guess = line && line.length <= 60 && !hedged ? countryOf(line) : null;
    const code = guess === 'BR' ? null : guess;
    if (code) { done.push([p.name, code, line]); if (apply) await db.product.update({ where: { id: p.id }, data: { country: code } }); }
    else skipped.push([p.name, line || '(sem linha de origem)']);
  }
  console.log(`${apply ? 'GRAVADO' : 'SIMULAÇÃO (use --apply para gravar)'}: ${done.length} com país, ${skipped.length} ficaram sem país.\n`);
  for (const [n, c, l] of done) console.log(`  ${c}  ${n}   <- "${l}"`);
  console.log('\nFicaram sem país (escolha no painel, em Produtos):');
  for (const [n, l] of skipped) console.log(`  - ${n}   <- "${l.slice(0, 70)}"`);
} finally {
  await db.$disconnect();
  await stop();
}
