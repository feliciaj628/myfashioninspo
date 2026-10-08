// Production version of the dev-server `/gen-img` proxy in vite.config.ts.
// vercel.json rewrites /gen-img/image/<prompt>?… here; the Pollinations key stays on the server.

const UPSTREAM = 'https://gen.pollinations.ai';

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  // Only image generation is forwarded, so the key can't be spent on other endpoints.
  // The prompt comes from the original path, or from the rewrite's ?prompt= when the
  // platform hands the function its destination URL instead.
  const fromPath = url.pathname.match(/^\/gen-img\/image\/([^/]+)$/)?.[1];
  const prompt = fromPath ?? url.searchParams.get('prompt');
  if (!prompt) return new Response('Not found', { status: 404 });
  url.searchParams.delete('prompt');

  const key = process.env.POLLINATIONS_KEY;
  const target = `${UPSTREAM}/image/${fromPath ?? encodeURIComponent(prompt)}${url.search}`;
  const upstream = await fetch(target, { headers: key ? { authorization: `Bearer ${key}` } : {} });

  const headers = new Headers({ 'content-type': upstream.headers.get('content-type') ?? 'application/octet-stream' });
  // Same prompt + seed always renders the same image, so successful renders are cached at the
  // edge: reopening a look doesn't spend credits again
  if (upstream.ok) headers.set('cache-control', 'public, max-age=31536000, immutable');
  return new Response(upstream.body, { status: upstream.status, headers });
}
