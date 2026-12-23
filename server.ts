import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { env } from './server/config/env.ts';
import { aiRouter } from './server/routes/ai.ts';
import { automationRouter } from './server/routes/automation.ts';
import { browserRouter } from './server/routes/browser.ts';
import { downloadsRouter } from './server/routes/downloads.ts';
import { userscriptsRouter } from './server/routes/userscripts.ts';
import { vpnRouter } from './server/routes/vpn.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.disable('x-powered-by');

  app.use(express.json({ limit: '1mb' }));

  // Security headers compatible with iframe preview
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      brand: 'IFIE Browser',
      runtime: 'web',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/browser', browserRouter);
  app.use('/api/ai', aiRouter);
  app.use('/api/automation', automationRouter);
  app.use('/api/downloads', downloadsRouter);
  app.use('/api/userscripts', userscriptsRouter);
  app.use('/api/vpn', vpnRouter);

  const distDir = path.resolve(__dirname, 'dist');
  const isProd = env.nodeEnv === 'production' && fs.existsSync(distDir);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir, { index: false }));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(env.port, '0.0.0.0', () => {
    console.log(`IFIE Browser server running on http://0.0.0.0:${env.port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start IFIE Browser server:', err);
  process.exit(1);
});
