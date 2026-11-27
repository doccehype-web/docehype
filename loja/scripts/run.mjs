import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { ensureDb } from './db.mjs';

const mode = process.argv[2] || 'dev';
let stop = await ensureDb();
let busy = false;
// Se o banco cair (ex.: outro terminal que o ligou foi fechado), religa sozinho.
const watch = setInterval(async () => {
  if (busy) return;
  busy = true;
  try {
    const next = await ensureDb();
    if (next.owner) stop = next;
  } catch (e) {
    console.error('[db] falha ao religar:', e?.message ?? e);
  }
  busy = false;
}, 4000);

const next = createRequire(import.meta.url).resolve('next/dist/bin/next');
// Só escuta no próprio computador (defina HOST=0.0.0.0 para expor na rede).
const child = spawn(process.execPath, [next, mode, '-p', process.env.PORT || '3000', '-H', process.env.HOST || '127.0.0.1'], { stdio: 'inherit' });
const quit = async (code = 0) => { clearInterval(watch); await stop(); process.exit(code); };
child.on('exit', (c) => quit(c ?? 0));
process.on('SIGINT', () => child.kill('SIGINT'));
process.on('SIGTERM', () => child.kill('SIGTERM'));
