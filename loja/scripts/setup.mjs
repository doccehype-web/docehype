// Primeira execução: sobe o banco, cria as tabelas e importa o catálogo.
import { execSync } from 'node:child_process';
import { ensureDb } from './db.mjs';

const stop = await ensureDb();
try {
  execSync('npx prisma db push', { stdio: 'inherit' });
  execSync('node scripts/seed.mjs', { stdio: 'inherit' });
} finally { await stop(); }
console.log('\nPronto! Agora rode: npm run dev');
