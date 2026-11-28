// `npm run dev`: runs the server with Vite middleware and restarts it when
// server code or .env changes. Frontend changes don't restart anything; Vite
// hot-reloads them in the browser.
//
// This replaces `node --watch`, which on Windows also restarted on changes
// elsewhere in the project (e.g. Vite's cache in node_modules/.vite) and got
// stuck in a restart loop.

import { spawn } from 'node:child_process';
import { existsSync, watch } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = ['--env-file-if-exists=.env', 'server/index.js', '--dev'];

let child = null;
let restarting = false;

function start() {
  child = spawn(process.execPath, args, { cwd: root, stdio: 'inherit' });
  child.on('exit', (code, signal) => {
    child = null;
    if (restarting) {
      restarting = false;
      start();
    } else if (signal !== 'SIGTERM') {
      console.log(`\nServer stopped (exit code ${code}). Fix the error and save a file in server/ or .env to restart.`);
    }
  });
}

let timer = null;
function scheduleRestart(file) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    console.log(`\n${file} changed, restarting…`);
    if (child) {
      restarting = true;
      child.kill('SIGTERM');
    } else {
      start();
    }
  }, 150);
}

watch(path.join(root, 'server'), { recursive: true }, (_event, file) => {
  if (file && /\.(js|mjs|json)$/.test(file)) scheduleRestart(`server/${file.replace(/\\/g, '/')}`);
});
// Watch the folder rather than the file so creating .env later is noticed too.
watch(root, (_event, file) => {
  if (file === '.env') scheduleRestart('.env');
});
if (!existsSync(path.join(root, '.env'))) console.log('No .env yet. Copy .env.example to .env; the server restarts when you save it.');

start();

const stop = () => {
  if (child) child.kill('SIGTERM');
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
