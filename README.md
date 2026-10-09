# My Fashion Inspo

A React + Vite app that generates one outfit at a time from your personal style systems, with an AI-generated photo of the look.

## What it does

- **Style profile** (all optional, saved in `localStorage`): color season (12 seasons), Kibbe type (13 IDs), Kitchener essence (7), aesthetic, and likes/dislikes.
- **Model size**: Thin (default), Midsize or Plus size, picked next to the occasion. It only changes the model in the photo, not the outfit.
- **Body Matrix (hidden for now)**: Ellie-Jean's width × length × shape system is built but switched off. `BODY_MATRIX_ENABLED` in `src/styleData.ts` turns it back on; a saved Body Matrix choice is kept meanwhile.
- **Aesthetic**: Old money, Dark academia, Cottagecore, Coastal, Y2K, Streetwear, Minimalist, Grunge, Boho, Preppy, Athleisure, Feminine. With several picked, each Generate focuses on the next one in turn. Grunge covers soft/fairy grunge through dark/punk grunge (band and skull tees, mesh, fishnets, babydoll and slip dresses, chokers, studs and chains, platforms and high-tops).
- **Outfit generation** (`src/engine.ts`): picks a curated outfit recipe tagged with the focused aesthetic, then the garments, ranked against researched rules for your Kibbe type and essence. Body Matrix sets necklines, hems, layer lengths and shoe/bag shapes; Kibbe sets fabric; the color season sets the palette, with colors scored so they pair well (no near-miss hues, no muddy same-lightness pairs, shoes and bag matched). Recent pieces are rotated out so consecutive looks differ. Dislikes exclude garments; a liked piece replaces the matching garment. No double denim. Tights and socks (the Legwear slot) only appear when the legs show: skirts, shorts, dresses, or fishnets under ripped jeans.
- **AI photo**: a full-length lookbook image via Pollinations. The browser POSTs only the outfit's pieces to `/api/outfit-image`; the server checks them against the catalog and returns a signed image link (`/api/outfit-image?o=…&sig=…`). That link holds the outfit data, never the prompt, and only the server can sign one, so the key can only ever draw this site's outfits. Because it's a plain URL, browsers and Vercel's edge cache each image and Google Lens ("Find similar") can open it.
- **Styling rules**: each look lists the rules that shaped it.
- **Report a problem**: a link under each image opens a short form (what looks wrong + optional details). Each report becomes a GitHub issue labeled `image-report`, with the pieces, a link that re-renders the same picture, and the full image prompt and seed (rebuilt on the server).

## Run

```bash
npm install
npm run dev   # → http://localhost:5173
```

## AI outfit photos

1. Create a key at [enter.pollinations.ai](https://enter.pollinations.ai)
2. Copy `.dev.vars.example` to `.dev.vars` and set `POLLINATIONS_KEY=sk_…` and `IMAGE_LINK_SECRET` (any long random string).
3. Restart `npm run dev`. The dev server runs the Worker (`worker/index.ts`) in Cloudflare's local runtime, so the key stays server-side and never ships to the browser.

Images are generated on demand, one per click. Each image's signed link is cached for a year by the browser and Cloudflare's edge, so reloading a look or switching model size doesn't pay again. Google Lens only appears on the live site (it can't reach localhost).

## Architecture

| File | Role |
|---|---|
| `src/styleData.ts` | color seasons, Kibbe types, essences, Body Matrix, styles, occasions |
| `src/stylingRules.ts` | researched rules per Kibbe type, essence, style and occasion |
| `src/formulas.ts` | curated outfit recipes per occasion |
| `src/bodyMatrix.ts` | Body Matrix cut details, clash rules, hem/length retuning |
| `src/engine.ts` | seeded outfit generation and rule scoring |
| `src/catalog.ts` | server-side image prompt builder (`buildPrompt`) |
| `src/outfitImage.ts` | image request shape + validation against the catalog |
| `src/imageClient.ts` | browser side: POSTs for a signed link, builds the Lens link |
| `src/account.ts` | browser side of auth/checkout (`/api/me`, `/api/auth/*`, `/api/checkout`) |
| `src/packs.ts` | the two image packs for sale (ids + prices; server reads prices here) |
| `worker/index.ts` | the Worker: routes `/api/*`, serves the built site for everything else |
| `worker/routes/outfitImage.ts` | POST validates & returns a signed link; GET verifies + renders via Pollinations |
| `worker/imageLink.ts` | signs/verifies image links (HMAC-SHA256, `IMAGE_LINK_SECRET`) |
| `worker/quota.ts` | daily free limits + paid-credit spending in Upstash Redis |
| `worker/auth.ts` | email sign-in codes, sessions (HttpOnly cookie), Redis |
| `worker/email.ts` | sends the sign-in code via Resend |
| `worker/credits.ts` | paid image credits; `addCreditsOnce` is safe to retry |
| `worker/routes/billing.ts` | Stripe Checkout session, webhook (signature-verified), post-checkout confirm |
| `worker/routes/reportImage.ts` | "Report a problem" → GitHub issue |
| `worker/redis.ts` | Upstash Redis REST client |
| `worker/env.ts` | reads Worker's secrets/vars (`wrangler secret put`, `.dev.vars`) |
| `wrangler.jsonc` | Worker name, static-assets binding, route order |

## Deploy (Cloudflare)

The site and its API are one Worker. Everything is free until you sell images, and stays cheap after.

1. **Install + log in:** `npm install` then `npx wrangler login` (opens a browser to your Cloudflare account — create one free at cloudflare.com if needed).
2. **Set secrets:** `npx wrangler secret put POLLINATIONS_KEY` (paste the Pollinations key), `npx wrangler secret put IMAGE_LINK_SECRET` (any long random string).
3. **Domain:** `routes` in `wrangler.jsonc` attaches `myfashioninspo.com` and `www.myfashioninspo.com` to the Worker; on deploy Cloudflare creates their DNS records and HTTPS certificates. The domain's DNS is on Cloudflare, so this needs no registrar change, but any existing A, AAAA or CNAME record for either name (e.g. left over from Vercel) must be deleted first: Cloudflare dashboard → `myfashioninspo.com` → DNS → Records.
4. **Deploy:** `npm run deploy`. `wrangler.jsonc` serves every non-`/api/` path from `dist/` (the built React app) with single-page-app fallback, and routes `/api/*` to the Worker first.

### Daily limits (Upstash Redis)

Each visitor gets 15 free images/day (site total 200) by default; configurable via `DAILY_IMAGE_LIMIT_PER_VISITOR` / `DAILY_IMAGE_LIMIT_SITE` in `wrangler.jsonc` `vars`.

1. Create a free database at [upstash.com](https://upstash.com) → Redis → Create Database (type: Regional, pick a region near you).
2. Copy its **REST URL** and **REST Token**.
3. `npx wrangler secret put UPSTASH_REDIS_REST_URL` and `npx wrangler secret put UPSTASH_REDIS_REST_TOKEN`. Redeploy.

Without these in production, image generation pauses (fail-closed) rather than running unlimited. Locally, leaving them out turns limits off for dev.

**Unlimited testing account:** `npx wrangler secret put UNLIMITED_IMAGE_EMAILS` and enter your sign-in email (comma-separate several). While signed in to that account, images skip the daily allowance, credits and the site cap; the header shows "Unlimited images". Locally, add the same line to `.dev.vars`.

### Accounts (email sign-in)

Sign-in uses a 6-digit code emailed to the visitor (no passwords). It needs Redis (above) plus:

1. Sign up at [resend.com](https://resend.com), add `myfashioninspo.com` as a domain (DNS records Resend shows) or use their `onboarding@resend.dev` sender while testing.
2. `npx wrangler secret put RESEND_API_KEY` and set `EMAIL_FROM` in `wrangler.jsonc` `vars` (e.g. `"My Fashion Inspo <login@myfashioninspo.com>"`).

Locally without Resend, codes print to the dev-server console instead of emailing.

### Selling image packs (Stripe)

1. [stripe.com](https://stripe.com) → Developers → API keys → copy the **Secret key** (`sk_live_…`; use `sk_test_…` to test). `npx wrangler secret put STRIPE_SECRET_KEY`.
2. Dashboard → Developers → Webhooks → Add endpoint → `https://myfashioninspo.com/api/stripe-webhook`, event `checkout.session.completed` (plus `checkout.session.async_payment_succeeded`). Copy its **Signing secret** → `npx wrangler secret put STRIPE_WEBHOOK_SECRET`.
3. Redeploy. The "Buy images" button appears (it's hidden until `payments` is on), signed-in visitors get a Stripe checkout, and paid images land in their account — exactly once, verified by signature, and retried safely on webhook redelivery.

### Image reports

1. GitHub → Settings → Developer settings → Fine-grained tokens → **Only select repositories** → this repo → Repository permissions → **Issues: Read and write**.
2. `npx wrangler secret put GITHUB_TOKEN` and set `GITHUB_REPO` (`owner/repo`) in `wrangler.jsonc` `vars`. Redeploy.
