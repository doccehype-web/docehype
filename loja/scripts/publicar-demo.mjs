// Cria as tabelas e importa o catálogo no banco da demonstração online.
// Uso: coloque a conexão do banco em loja/.env.demo (não vai para o Git) e rode:
//   node scripts/publicar-demo.mjs
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = path.join(app, '.env.demo');
if (!fs.existsSync(file)) {
  console.error('Crie o arquivo loja/.env.demo com a linha: DATABASE_URL="postgresql://..."');
  process.exit(1);
}
const values = Object.fromEntries(fs.readFileSync(file, 'utf8').split(/\r?\n/)
  .map((l) => l.match(/^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$/)).filter(Boolean).map((m) => [m[1], m[2]]));
// Para criar tabelas, a conexão direta (sem pool) é a mais segura.
const url = values.DATABASE_URL_UNPOOLED || values.DATABASE_URL;
if (!url || !/^postgres(ql)?:\/\//.test(url) || /@(127\.0\.0\.1|localhost)[:/]/.test(url)) {
  console.error('loja/.env.demo precisa de um DATABASE_URL de um banco online.');
  process.exit(1);
}
const env = { ...process.env, DATABASE_URL: url, DEMO_MODE: '1', SITE_URL: values.SITE_URL || 'https://loja-liart-seven.vercel.app' };
const run = (cmd) => execSync(cmd, { cwd: app, env, stdio: 'inherit' });
console.log(`Preparando o banco em ${new URL(url).hostname} ...`);
run('npx prisma db push');
run('node scripts/seed.mjs');
console.log('\nBanco da demonstração pronto.');
