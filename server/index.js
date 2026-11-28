// One process serves everything:
//   /api/auth/*  -> Better Auth (sign-up, sign-in, sessions)
//   /api/*  -> Express API backed by Neon Postgres
//   /*      -> the React app (Vite dev middleware with HMR in dev, built files from dist/ in prod)
//
//   npm run dev    node server/dev.js  (runs index.js --dev, restarts on server/ or .env changes)
//   npm start      node server/index.js        (run `npm run build` first)

import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { toNodeHandler } from 'better-auth/node';
import { api } from './api.js';
import { auth, migrateAuth } from './auth.js';
import { migrate, pool } from './db.js';

const isDev = process.argv.includes('--dev');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT) || (isDev ? 5173 : 3000);

const app = express();
app.disable('x-powered-by');
const server = createServer(app);

// Better Auth reads the raw request body itself, so it must come before any JSON parser.
app.all('/api/auth/*splat', toNodeHandler(auth));
app.use('/api', api);

if (isDev) {
  // Imported only in dev, so production installs can skip devDependencies.
  const { createServer: createVite } = await import('vite');
  // Import the config ourselves instead of letting Vite load it: Vite would write a
  // temporary vite.config.js.timestamp-*.mjs file, and `node --watch` restarts on it forever.
  const { default: viteConfig } = await import('../vite.config.js');
  const vite = await createVite({
    ...viteConfig,
    configFile: false,
    root,
    appType: 'spa',
    server: { middlewareMode: true, hmr: { server } },
  });
  app.use(vite.middlewares);
} else {
  const dist = path.join(root, 'dist');
  if (!existsSync(path.join(dist, 'index.html'))) {
    console.error('dist/ not found. Run `npm run build` before `npm start`.');
    process.exit(1);
  }
  // Hashed bundles can be cached forever; index.html must always be fresh.
  app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y' }));
  app.use(express.static(dist, { index: false }));
  // Client-side routes (/product/:id, /orders, …) all get the SPA shell.
  app.get('/{*path}', (_req, res) => {
    res.set('Cache-Control', 'no-cache').sendFile(path.join(dist, 'index.html'));
  });
}

await migrateAuth(); // auth tables first: orders reference "user"
await migrate();
server.listen(port, () => {
  console.log(`ShopEase${isDev ? ' (dev)' : ''} running at http://localhost:${port}`);
});

const shutdown = () => {
  server.close();
  pool.end().finally(() => process.exit(0));
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
