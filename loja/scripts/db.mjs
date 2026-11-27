// PostgreSQL embutido para desenvolvimento local (sem Docker).
// Em produção (Coolify) basta apontar DATABASE_URL para o Postgres do servidor.
import EmbeddedPostgres from 'embedded-postgres';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = path.join(root, '.postgres-data');

export function loadEnv() {
  const file = path.join(root, '.env');
  if (!fs.existsSync(file)) fs.copyFileSync(path.join(root, '.env.example'), file);
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
  }
}

const portOpen = (port) => new Promise((resolve) => {
  const s = net.connect(port, '127.0.0.1');
  s.once('connect', () => { s.destroy(); resolve(true); });
  s.once('error', () => resolve(false));
});

// Garante o banco no ar. Retorna uma função que o desliga (se foi este processo que ligou).
export async function ensureDb() {
  loadEnv();
  const url = new URL(process.env.DATABASE_URL);
  const port = Number(url.port || 5432);
  // Banco hospedado (demonstração online ou produção): nada para ligar aqui.
  if (!['127.0.0.1', 'localhost'].includes(url.hostname)) return async () => {};
  if (await portOpen(port)) return async () => {};
  const pg = new EmbeddedPostgres({
    databaseDir: dataDir, port, persistent: true,
    user: url.username, password: decodeURIComponent(url.password),
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
    onLog: () => {},
  });
  const fresh = !fs.existsSync(path.join(dataDir, 'PG_VERSION'));
  if (fresh) await pg.initialise();
  await pg.start();
  if (fresh) await pg.createDatabase(url.pathname.slice(1));
  console.log(`[db] PostgreSQL local na porta ${port}`);
  const stopper = () => pg.stop();
  stopper.owner = true;
  return stopper;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const stop = await ensureDb();
  console.log('[db] rodando. Ctrl+C para desligar.');
  const quit = async () => { await stop(); process.exit(0); };
  process.on('SIGINT', quit); process.on('SIGTERM', quit);
  setInterval(() => {}, 1 << 30);
}
