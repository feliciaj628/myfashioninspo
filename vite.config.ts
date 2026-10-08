import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type ProxyOptions } from 'vite';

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
    plugins: [react()],
    server: { proxy },
    preview: { proxy },
  };
});
