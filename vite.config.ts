import type { IncomingMessage, ServerResponse } from 'node:http';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Connect, type Plugin, type ProxyOptions } from 'vite';

type ReportHandler = { POST: (request: Request) => Promise<Response> };

/** Runs api/report-image.ts under `npm run dev` / `preview`, the same handler Vercel runs in
 * production, so the report button works locally. GITHUB_TOKEN / GITHUB_REPO come from .env. */
function reportImageApi(env: Record<string, string>): Plugin {
  const route = '/api/report-image';
  const handle = (load: () => Promise<ReportHandler>) => async (req: IncomingMessage, res: ServerResponse) => {
    if (req.method !== 'POST') {
      res.statusCode = 405;
      res.end();
      return;
    }
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    for (const k of ['GITHUB_TOKEN', 'GITHUB_REPO']) if (env[k]) process.env[k] = env[k];
    const { POST } = await load();
    const out = await POST(
      new Request(`http://${req.headers.host}${route}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: Buffer.concat(chunks) }),
    );
    res.statusCode = out.status;
    out.headers.forEach((v, k) => res.setHeader(k, v));
    res.end(Buffer.from(await out.arrayBuffer()));
  };
  const mount = (middlewares: Connect.Server, load: () => Promise<ReportHandler>): void => {
    middlewares.use(route, handle(load));
  };
  return {
    name: 'report-image-api',
    configureServer: (server) => mount(server.middlewares, () => server.ssrLoadModule('/api/report-image.ts') as Promise<ReportHandler>),
    configurePreviewServer: (server) => mount(server.middlewares, () => import('./api/report-image.ts')),
  };
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ''); // '' = load unprefixed vars too
  const imgKey = env.POLLINATIONS_KEY;

  const proxy: Record<string, ProxyOptions> = {
    // Pollinations image gen. Browser requests get Turnstile-blocked; proxy
    // strips Origin/Referer and injects the Bearer key from .env
    // (POLLINATIONS_KEY=sk_…). No key → upstream 401 → the card shows
    // "Image failed to load".
    '/gen-img': {
      target: 'https://gen.pollinations.ai',
      changeOrigin: true,
      rewrite: (p) => p.replace(/^\/gen-img/, ''),
      configure: (proxyServer) => {
        proxyServer.on('proxyReq', (req) => {
          req.removeHeader('referer');
          req.removeHeader('origin');
          if (imgKey) req.setHeader('authorization', `Bearer ${imgKey}`);
        });
      },
    },
  };

  return {
    plugins: [react(), reportImageApi(env)],
    server: { proxy },
    preview: { proxy },
  };
});
