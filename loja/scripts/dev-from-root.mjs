// Permite iniciar o servidor a partir da pasta raiz do projeto.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

process.chdir(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));
process.argv[2] = 'dev';
await import('./run.mjs');
