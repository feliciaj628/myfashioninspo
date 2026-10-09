import { cloudflare } from '@cloudflare/vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The Cloudflare plugin runs worker/index.ts (the /api/* routes) inside the real Workers runtime
// during `npm run dev` and `npm run preview`, with secrets from .dev.vars, so local behaves like
// the deployed site. `npm run build` outputs the site and the Worker together for `npm run deploy`.
// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), cloudflare()],
});
