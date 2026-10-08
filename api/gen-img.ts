// Production version of the dev-server `/gen-img` proxy in vite.config.ts.
// vercel.json rewrites /gen-img/image/<prompt>?… here; the Pollinations key stays on the server.

const UPSTREAM = 'https://gen.pollinations.ai';
// Model and size are fixed here, not taken from the request, so nobody can spend the key on a
// pricier model or a bigger render. Keep in sync with IMAGE_MODEL and the size in src/catalog.ts.
const LOCKED_PARAMS = { model: 'zimage', width: '512', height: '768', nologo: 'true' };
const MAX_PROMPT_CHARS = 2000;

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  // Only image generation is forwarded, so the key can't be spent on other endpoints.
  // The prompt comes from the original path, or from the rewrite's ?prompt= when the
  // platform hands the function its destination URL instead.
  const fromPath = url.pathname.match(/^\/gen-img\/image\/([^/]+)$/)?.[1];
  const encodedPrompt = fromPath ?? (url.searchParams.has('prompt') ? encodeURIComponent(url.searchParams.get('prompt')!) : null);
  if (!encodedPrompt) return new Response('Not found', { status: 404 });
  if (encodedPrompt.length > MAX_PROMPT_CHARS) return new Response('Prompt too long', { status: 414 });

  const params = new URLSearchParams(LOCKED_PARAMS);
  const seed = url.searchParams.get('seed');
  if (seed && /^\d{1,10}$/.test(seed)) params.set('seed', seed);

  // Trimmed: a value pasted into the Vercel dashboard can pick up a stray space or newline
  const key = process.env.POLLINATIONS_KEY?.trim();
  // Fail here instead of forwarding a keyless request, which Pollinations answers with a vague 401
  if (!key) return new Response('POLLINATIONS_KEY is not set for this deployment', { status: 500 });
  const target = `${UPSTREAM}/image/${encodedPrompt}?${params}`;
  const upstream = await fetch(target, { headers: { authorization: `Bearer ${key}` } });

  const headers = new Headers({ 'content-type': upstream.headers.get('content-type') ?? 'application/octet-stream' });
  // Same prompt + seed always renders the same image, so successful renders are cached at the
  // edge: reopening a look doesn't spend credits again
  if (upstream.ok) headers.set('cache-control', 'public, max-age=31536000, immutable');
  return new Response(upstream.body, { status: upstream.status, headers });
}
