// Every request that isn't an API route: the canonical address, the built site's files and pages,
// and the headers that go with them. The Worker runs first for all paths (run_worker_first in
// wrangler.jsonc), so this is the one place that decides what a URL returns.
//
//   - www.myfashioninspo.com and plain http redirect (301) to https://myfashioninspo.com, so there
//     is one copy of the site for search engines and one session cookie
//   - /assets/* (content-hashed names) are kept a year; /home/* photos a day; a missing file is a
//     real 404, never the app's HTML
//   - the app's pages (/, /create, /saved, /rate) get their own <title>, description and canonical
//     link; the private ones are noindex; any other path is a real 404 page (noindex)
//   - every HTML page gets the security headers (CSP, no framing, nosniff, referrer policy)

import { isProduction, type Env } from './env.js';

const SITE = 'https://myfashioninspo.com';
const APEX = 'myfashioninspo.com';
const REDIRECT_HOSTS = new Set([APEX, `www.${APEX}`]);

/** The app's pages, as App.tsx routes them, with what search results and tabs show for each */
const PAGES: Record<string, { title: string; description?: string; noindex?: boolean }> = {
  '/': { title: 'MyFashionInspo | Outfits picked for your colors and your shape' },
  '/create': {
    title: 'Create an outfit | MyFashionInspo',
    description: 'Pick an occasion and generate a complete outfit from your color season, Kibbe type and essence, shown on a model in an AI photo.',
  },
  '/saved': { title: 'Saved outfits | MyFashionInspo', noindex: true },
  '/rate': { title: 'Rate outfits | MyFashionInspo', noindex: true },
};

/** Static pages served as files (public/*.html), by their clean URL */
const STATIC_PAGES = new Set(['/privacy', '/terms']);

// Scripts and styles come from the site itself (Google Fonts' stylesheet aside); images also from
// data:/blob: URLs (the share banner is drawn on a canvas); API calls stay on the site; forms only
// post to the site (Stripe checkout is a navigation, not a form). Inline <style> blocks in
// privacy.html and terms.html, and React's style attributes, need 'unsafe-inline' for styles only.
// The dev server (npm run dev) adds one inline <script> to index.html, React Refresh's preamble;
// without it every component throws and the page stays blank, so only local dev allows inline
// scripts. The built site has none.
const csp = (env: Env) =>
  [
    "default-src 'self'",
    isProduction(env) ? "script-src 'self'" : "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob:",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; ');

function withSecurityHeaders(res: Response, env: Env): Response {
  const out = new Response(res.body, res);
  out.headers.set('content-security-policy', csp(env));
  out.headers.set('x-content-type-options', 'nosniff');
  out.headers.set('x-frame-options', 'DENY');
  out.headers.set('referrer-policy', 'strict-origin-when-cross-origin');
  out.headers.set('permissions-policy', 'camera=(), microphone=(), geolocation=()');
  return out;
}

const escapeAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** index.html with this page's title, description, canonical link and robots tag. */
function rewritePage(html: Response, path: string): Response {
  const page = PAGES[path];
  const canonical = `${SITE}${path === '/' ? '/' : path}`;
  let rewriter = new HTMLRewriter()
    .on('title', { element: (e) => void e.setInnerContent(page.title) })
    .on('meta[property="og:url"]', { element: (e) => void e.setAttribute('content', canonical) })
    .on('head', {
      element: (e) => {
        e.append(`<link rel="canonical" href="${escapeAttr(canonical)}" />`, { html: true });
        if (page.noindex) e.append('<meta name="robots" content="noindex" />', { html: true });
      },
    });
  if (page.description) rewriter = rewriter.on('meta[name="description"]', { element: (e) => void e.setAttribute('content', page.description!) });
  return rewriter.transform(html);
}

const NOT_FOUND_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="robots" content="noindex" />
    <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png" />
    <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16.png" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <title>Page not found | MyFashionInspo</title>
    <style>
      body { font-family: -apple-system, 'Segoe UI', Roboto, sans-serif; color: #1b2430; background: #f4f7fa; margin: 0; display: grid; place-items: center; min-height: 100vh; text-align: center; padding: 1.5rem; }
      h1 { font-family: Georgia, serif; font-weight: 400; margin: 0 0 0.5rem; }
      a { color: #2f587d; font-weight: 600; }
    </style>
  </head>
  <body>
    <main>
      <h1>Page not found</h1>
      <p>That page doesn't exist. <a href="/">Go to MyFashionInspo</a> or <a href="/create">create an outfit</a>.</p>
    </main>
  </body>
</html>`;

/** Any request that isn't for /api/*. */
export async function serveSite(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);

  // One canonical address: https, no www. Only for the real domain (not localhost or workers.dev).
  if (REDIRECT_HOSTS.has(url.hostname) && (url.hostname !== APEX || url.protocol === 'http:')) {
    return Response.redirect(`${SITE}${url.pathname}${url.search}`, 301);
  }

  const path = url.pathname.replace(/\/+$/, '') || '/';

  // Built files and photos
  if (path.startsWith('/assets/') || path.startsWith('/home/')) {
    const asset = await env.ASSETS.fetch(request);
    if (asset.status === 304) return asset;
    if (!asset.ok || asset.headers.get('content-type')?.startsWith('text/html')) {
      return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
    }
    const res = new Response(asset.body, asset);
    res.headers.set('cache-control', path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=86400, stale-while-revalidate=604800');
    res.headers.set('x-content-type-options', 'nosniff');
    return res;
  }

  // The app's pages: index.html with the page's own title and tags. Fetched without the browser's
  // If-None-Match and sent without index.html's ETag: the rewritten page differs from the file, so a
  // "not modified" answer about the file would keep a stale title in the browser.
  if (path in PAGES) {
    const html = await env.ASSETS.fetch(new URL('/', url));
    const page = withSecurityHeaders(rewritePage(html, path), env);
    page.headers.delete('etag');
    page.headers.set('cache-control', 'no-cache');
    return page;
  }

  // Static pages and other files in public/ (favicon, robots.txt, sitemap.xml); a path that isn't
  // one of them would come back as the app's index.html, so that's turned into a 404 page
  const asset = await env.ASSETS.fetch(request);
  const isHtml = asset.headers.get('content-type')?.startsWith('text/html');
  if (asset.ok && (!isHtml || STATIC_PAGES.has(path))) return isHtml ? withSecurityHeaders(asset, env) : asset;
  if (asset.status === 304) return asset;
  return withSecurityHeaders(new Response(NOT_FOUND_HTML, { status: 404, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } }), env);
}

/** True when a state-changing API request comes from the site's own pages. Browsers send
 * Sec-Fetch-Site on every request; a cross-site form post (which can't set headers, so it would
 * otherwise reach request.json() as text/plain) says "cross-site". Requests without the header
 * (curl, old browsers) are let through: the check stops other sites' pages, not scripts, which
 * the per-route limits already handle. Stripe's webhook is exempt: it's server to server and
 * verified by signature. */
export function sameSitePost(request: Request, pathname: string): boolean {
  if (request.method === 'GET' || request.method === 'HEAD' || pathname === '/api/stripe-webhook') return true;
  const site = request.headers.get('sec-fetch-site');
  if (site) return site === 'same-origin' || site === 'none';
  const origin = request.headers.get('origin');
  return !origin || origin === new URL(request.url).origin;
}
