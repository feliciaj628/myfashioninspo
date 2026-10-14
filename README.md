# MyFashionInspo

A React + Vite app that generates one outfit at a time from your personal style systems, with an AI-generated photo of the look.

## What it does

- **Style profile** (all optional, saved in `localStorage`): color season (12 seasons), Kibbe type (13 IDs), Kitchener essence (7), aesthetic, and likes/dislikes.
- **Model size**: four sizes (internally Thin (default), Midsize, Plus size, Extended plus size), picked next to the occasion as upright pills that widen with each size (`src/components/SizeIcon.tsx`), so no body or garment is drawn. The picker never shows the size names, not even on hover, so nobody sees themselves labeled; screen readers hear "Size 1"–"Size 4". The names appear only in internal image reports. It only changes the model in the photo, not the outfit. With a Kibbe type picked, the model also has that type's frame (height, bone structure, curves; `KIBBE_FRAME` in `src/catalog.ts`), so a plus-size Dramatic is tall and angular and a thin Romantic is curvy. At Thin and Midsize, frames come from `KIBBE_FRAME_THIN` / `KIBBE_FRAME_MIDSIZE`, which describe each type's proportions without curve or "broad" words, since those render the model a size or two larger.
- **Body Matrix (hidden for now)**: Ellie-Jean's width × length × shape system is built but switched off. `BODY_MATRIX_ENABLED` in `src/styleData.ts` turns it back on; a saved Body Matrix choice is kept meanwhile.
- **Aesthetic**: Old money, Dark academia, Cottagecore, Coastal, Y2K, Streetwear, Minimalist, Grunge, Boho, Preppy, Athleisure, Feminine. With several picked, each Generate focuses on the next one in turn. Grunge covers soft/fairy grunge through dark/punk grunge (band and skull tees, mesh, fishnets, babydoll and slip dresses, chokers, studs and chains, platforms and high-tops).
- **Outfit generation** (`src/engine.ts`): builds about two dozen complete candidate looks from the recipes tagged with the focused aesthetic, scores each look as a whole, and picks one at random from the best few, so looks hold together but still vary. Each style system has its own job, scored on garment traits (`src/garments.ts`) so they add up instead of cancelling out:
  - **Occasion**: the formality band (everyday 1–2.6 … event 3.8–5).
  - **Aesthetic**: which recipes and signature pieces (two signature pieces per look), and the basic silhouette. When the aesthetic has both dress and separates recipes, each look first rolls which it is, and a dress comes up at most 20% of the time for everyday and weekend, 25% for work, 35% for date and 50% for event (less if the aesthetic has fewer dress recipes). Feminine, cottagecore and boho are mostly dress recipes, so without this cap most of their looks were dresses. Most aesthetics set a silhouette limit that at least one clothing piece has to meet: streetwear and grunge one relaxed piece, old money, dark academia and preppy one tailored or firm piece, minimalist one clean straight line, boho, cottagecore and feminine one soft curved line, athleisure one soft stretch piece. Grunge and dark academia also need darkness: their base and second colors come from the darkest colors of the user's palette (deep brown, olive, charcoal, navy), and when the season has nothing dark enough (Light Spring, Light Summer, Soft Autumn) charcoal is used as an off-palette base, or black if charcoal is disliked.
  - **Kibbe**: fit, fabric and length within the aesthetic's silhouette. Each option is scored as it will be worn, in the type's fabric. A piece past the type's limits is recut instead of removed: a Romantic's oversized band tee becomes a fitted band tee, a Gamine's maxi skirt a midi, and for the Natural family (which needs movement) a stiff A-line, pencil or pleated skirt becomes a flowy or tiered one. Where the two disagree, the aesthetic wins: Kibbe's targets are held inside the aesthetic's limits, and no recut, jean cut or fabric takes a piece further outside them. A Romantic in streetwear gets a relaxed hoodie (not a fitted one) and keeps the baggy or wide-leg jeans instead of a cropped skinny flare in sateen denim. In the whole-look score the Kibbe fit is capped, so it can't outweigh the cohesion rules: one fully mismatched axis on one piece costs about as much as the worst color clash.
  - **Essence**: the finish (detail scale, edge, texture) and the vibe of shoes, bag and jewellery.
  - **Color season**: the palette, with colors scored so they pair well (no near-miss hues, no muddy same-lightness pairs, no almost-matches like dusty rose next to rose taupe, and never peach with navy, which the hue math rated well but looks bad). Navy shoes and bags don't go under all-light clothes that carry a color (light tan top and butter yellow skirt): there they'd be a heavy third color, so those looks take tan, light tan or a light gray leather instead. Each season has 6–7 neutrals, 8–10 accents and 5–6 leather colors. Any neutral pair that scores well can be picked, not only the very best few, and colors from the last few looks go to the back of the queue (clothing colors for about 3 looks, accents for 5), so consecutive looks move through the palette instead of repeating the same white-and-navy. New color names were checked on rendered images; names the model misreads are swapped ("Light Navy" drew light blue, so it's "Slate Navy").

  The look's score also keeps the pieces close in formality, one fabric season per look (no linen next to brushed wool), and shoes in the clothes' vibe (no pointed mules with cargo pants). Shoes also suit the clothes' weather, judged on the warmth trait: no sandals, slides or espadrilles with a coat, a wool or cable knit or corduroy, and no boots when every piece is summer-weight (linen, a camisole, shorts), except combat boots in grunge and western boots in boho, where boots with a light dress are the point. A look shows at most four colors counting shoes, bag, legwear and accessories (metal jewellery doesn't count, a denim wash is one color), and at most two loud pieces across every slot: a statement word (sequin, fringe, corset) or bold or hard-edged detail in the traits (chunky, turquoise, bell sleeves, studs, buckle straps, military trim), so a corset with punk pants, a military jacket and fingerless gloves stays a costume the engine won't build. The signature-piece swap respects the same cap. These run as slot filters (a slot with nothing that fits falls back as before) and as large penalties in the look score, so a clean candidate always wins when there is one. Sneakers and canvas pieces come in white or black, not the season's leather color; when the season wears neither and the look doesn't already have it, they take a light neutral already in the look instead (natural canvas reads as cream or stone). Body Matrix sets necklines, hems, layer lengths and shoe/bag shapes. Recent pieces are rotated out so consecutive looks differ. Dislikes exclude garments; a liked piece replaces the matching garment. No double denim. Tights and socks (the Legwear slot) only appear when the legs show: skirts, shorts, dresses, or fishnets under ripped jeans.

  Pieces of a set share one color: a velour hoodie and velour track pants, a track jacket and track pants, a sweatshirt over sweatpants, a suit's blazer and matching trousers, a matching knit or satin set. The set is read from the names (the same set fabric on the top half and the bottom, or a "matching" or "set" piece), and the second piece takes the first one's color before the look is scored, so the color count sees it.

  The top and bottom halves have to balance, judged on the volume and length traits: no full shape on both (a puff-sleeve blouse over a tiered skirt, a boxy tee over flared jeans, a bulky coat over a full dress), no cropped top over a low-rise bottom, no tunic over a long full skirt or long coat over a maxi with no waist, and, outside Y2K and feminine, no skin-tight top on a skin-tight bottom. These are taste rather than hard rules, so they only lower a look's score.

  A long-sleeve dress never goes under a blazer, coat or jacket: in the photo the image model split the layer's sleeves open and the dress sleeve showed through. Under one of those it takes a dress without long sleeves, and over a long-sleeve dress the layer is a cardigan, or left off.

  The pieces also come from one world, judged on each piece's vibe, shoes, bag and accessories included. A slinky camisole or satin mini doesn't go with preppy boat shoes or a polo, and a beachy straw bag, flat sandals or canvas tote doesn't go with tweed, brogues or a satchel; those pairs are filtered out piece by piece. Softer pairs (a camisole with tweed, sandals with a polo, sporty with scholarly, a hard-edged piece with a sweet one) only cost in the score. A pair the aesthetic mixes on purpose is fine: grunge is edgy and sweet, coastal is preppy and beachy. Shoes, bags and accessories in a vibe the aesthetic avoids (a casual crossbody in an old-money look at work, a studded bag in a cottagecore one) also cost a little, except in the register the occasion itself asks for: polished loafers and a structured bag are fine for streetwear at work, a canvas tote and boat shoes for old money on a weekend.

  Shoes and bags take colors from the season's leather palette (e.g. Soft Summer: taupe, soft navy, greige, soft plum; Winters: black, navy, white, red). A color has to sit well with the look's neutrals, and the colors from the last two looks are rotated out. A leather never almost-matches a clothing color (rose taupe loafers under a dusty rose dress): it either matches exactly or contrasts. About one look in five the bag matches the shoes; otherwise it's a second leather color that sits with them (contrasting or tonal, not a muddy near-match). Only one of the two can be a statement color like red or plum.

  Straw, woven and basket bags are treated as one kind of bag: outside summer-weight looks they're usually left out of the bag pool, and after one is shown the next couple of looks pick a different bag.
- **AI photo**: a full-length lookbook image via Pollinations. The browser POSTs only the outfit's pieces to `/api/outfit-image`; the server checks them against the catalog and returns a signed image link (`/api/outfit-image?o=…&sig=…`). That link holds the outfit data, never the prompt, and only the server can sign one, so the key can only ever draw this site's outfits. Because it's a plain URL, browsers and Cloudflare's edge cache each image.
- **Shop the pieces**: each piece in the list links to a Google Shopping search for that exact item (color, fabric, cut and garment). Google Lens isn't linked: it no longer loads images passed to it by URL, so the link opened to an empty results page.
- **Styling rules**: each look lists the rules that shaped it.
- **Report a problem**: a link under each image opens a short form (what looks wrong + optional details). Each report becomes a GitHub issue labeled `image-report`, with the pieces, a link that re-renders the same picture, and the full image prompt and seed (rebuilt on the server).
- **Rating outfits** (private, `/rate`): accounts on `RATER_EMAILS` get a "Rate outfits" link in the header. The page shows one generated outfit at a time, as its AI photo and piece list, built from a fixed queue that spreads across every aesthetic, occasion, Kibbe type, essence and season (`src/ratingQueue.ts`). Most outfits ask "Does this outfit go together?"; with a Kibbe type or essence in your saved profile, every fourth asks "Does this fit your type?" for your own type. Answers: Works, Okay, Doesn't work (with optional reasons, including "Photo is wrong" so image-model mistakes can be left out) and Not sure. Keys 1–4 and Enter. Ratings are saved to the account in Redis, so progress follows you across devices; "Undo last" removes the latest, and "Download ratings" exports them all as JSON. The next two photos start rendering in the background. Everyone else gets 404.

## Run

```bash
npm install
npm run dev   # → http://localhost:5173
```

## AI outfit photos

1. Create a key at [enter.pollinations.ai](https://enter.pollinations.ai)
2. Copy `.dev.vars.example` to `.dev.vars` and set `POLLINATIONS_KEY=sk_…` and `IMAGE_LINK_SECRET` (any long random string).
3. Restart `npm run dev`. The dev server runs the Worker (`worker/index.ts`) in Cloudflare's local runtime, so the key stays server-side and never ships to the browser.

Images are generated on demand, one per click. Each image's signed link is cached for a year by the browser and Cloudflare's edge, so reloading a look or switching model size doesn't pay again.

## Architecture

| File | Role |
|---|---|
| `src/styleData.ts` | color seasons, Kibbe types, essences, Body Matrix, styles, occasions |
| `src/stylingRules.ts` | researched rules per Kibbe type, essence, style and occasion (notes; style and occasion garment words) |
| `src/garments.ts` | garment traits read from each name: formality, warmth, and silhouette/finish axes |
| `src/styleProfile.ts` | Kibbe silhouette and essence finish targets, blended into one profile; Kibbe recut rules |
| `src/formulas.ts` | curated outfit recipes per occasion (174; about four per aesthetic per occasion) |
| `src/bodyMatrix.ts` | Body Matrix cut details, clash rules, hem/length retuning |
| `src/engine.ts` | seeded outfit generation: candidate looks scored as a whole |
| `src/catalog.ts` | server-side image prompt builder (`buildPrompt`): writes the outfit in wearing order, with an outer layer named as worn open over the top so the model keeps them separate; for sleeved layers it says where each hand is (one holding the bag, one at her side), so coats don't render with a hand lost in a pocket |
| `src/outfitImage.ts` | image request shape + validation against the catalog |
| `src/imageClient.ts` | browser side: POSTs for a signed image link |
| `src/account.ts` | browser side of auth/checkout (`/api/me`, `/api/auth/*`, `/api/checkout`) |
| `src/packs.ts` | the two image packs for sale (ids + prices; server reads prices here) |
| `worker/index.ts` | the Worker: routes `/api/*`, serves the built site for everything else |
| `worker/routes/outfitImage.ts` | POST validates & returns a signed link; GET verifies + renders via Pollinations |
| `worker/imageLink.ts` | signs/verifies image links (HMAC-SHA256, `IMAGE_LINK_SECRET`) |
| `worker/quota.ts` | daily free limits + paid-credit spending in Upstash Redis |
| `worker/auth.ts` | email sign-in codes, sessions (HttpOnly cookie), Redis |
| `worker/routes/profile.ts` | signed-in account's style profile (`GET`/`POST /api/profile`); loaded on sign-in, saved on change |
| `worker/email.ts` | sends the sign-in code via Resend |
| `worker/credits.ts` | paid image credits; `addCreditsOnce` is safe to retry |
| `worker/routes/billing.ts` | Stripe Checkout session, webhook (signature-verified), post-checkout confirm |
| `worker/routes/reportImage.ts` | "Report a problem" → GitHub issue |
| `worker/routes/ratings.ts` | private outfit ratings for `RATER_EMAILS` accounts: save, undo, list, JSON export (Redis list per account) |
| `src/ratingQueue.ts` | which outfits the rating page shows, built from fixed seeds so the queue is the same on every device |
| `src/components/RatePage.tsx` | the `/rate` page |
| `worker/redis.ts` | Upstash Redis REST client |
| `worker/env.ts` | reads Worker's secrets/vars (`wrangler secret put`, `.dev.vars`) |
| `wrangler.jsonc` | Worker name, static-assets binding, route order |
| `scripts/compare-models.ts` | renders the same outfits with several image models side by side (`npx tsx scripts/compare-models.ts 6 zimage microsoft/mai-image-2.6`); output in `compare-out/` |
| `scripts/outfit-metrics.ts` | measures 240 looks across every aesthetic, occasion and Kibbe/essence pairing (formality spread, season, shoe-formality and shoe-season clashes, colors per look and looks over 4 colors, loud pieces per look and looks over 2, sets in two colors, volume on both halves, skin-tight on both, cropped top over low-rise, long over long with no waist, opposite-vibe pairs, accessories in a vibe the aesthetic avoids, dark aesthetics' base/second lightness and all-light looks, aesthetic silhouette met overall and per aesthetic, type fit, image validation), then checks the catalog: every aesthetic has a rules entry and 2+ recipes per occasion, every recipe tag is a real aesthetic, every garment has known traits. Soft Autumn by default; `--season <id>` (or `--season none`) measures another palette. Run before and after changing the engine, aesthetics or recipes (`npx tsx scripts/outfit-metrics.ts --samples`) |

## Deploy (Cloudflare)

The site and its API are one Worker. Everything is free until you sell images, and stays cheap after.

1. **Install + log in:** `npm install` then `npx wrangler login` (opens a browser to your Cloudflare account — create one free at cloudflare.com if needed).
2. **Set secrets:** `npx wrangler secret put POLLINATIONS_KEY` (paste the Pollinations key), `npx wrangler secret put IMAGE_LINK_SECRET` (any long random string).
3. **Domain:** `routes` in `wrangler.jsonc` attaches `myfashioninspo.com` and `www.myfashioninspo.com` to the Worker; on deploy Cloudflare creates their DNS records and HTTPS certificates. The domain's DNS is on Cloudflare, so this needs no registrar change, but any existing A, AAAA or CNAME record for either name (e.g. left over from Vercel) must be deleted first: Cloudflare dashboard → `myfashioninspo.com` → DNS → Records.
4. **Deploy:** `npm run deploy`. `wrangler.jsonc` serves every non-`/api/` path from `dist/` (the built React app) with single-page-app fallback, and routes `/api/*` to the Worker first.

### Daily limits (Upstash Redis)

Each visitor gets 15 free images/day (site total 200) by default; configurable via `DAILY_IMAGE_LIMIT_PER_VISITOR` / `DAILY_IMAGE_LIMIT_SITE` (set as Worker secrets on the live site). Setting the per-visitor limit to `0` makes images paid-only: visitors without credits see "Images come in packs" with a Buy button, and the header counts bought images only.

1. Create a free database at [upstash.com](https://upstash.com) → Redis → Create Database (type: Regional, pick a region near you).
2. Copy its **REST URL** and **REST Token**.
3. `npx wrangler secret put UPSTASH_REDIS_REST_URL` and `npx wrangler secret put UPSTASH_REDIS_REST_TOKEN`. Redeploy.

Without these in production, image generation pauses (fail-closed) rather than running unlimited. Locally, leaving them out turns limits off for dev.

**Unlimited testing account:** `npx wrangler secret put UNLIMITED_IMAGE_EMAILS` and enter your sign-in email (comma-separate several). While signed in to that account, images skip the daily allowance, credits and the site cap; the header shows "Unlimited images". Locally, add the same line to `.dev.vars`.

**Rating outfits:** `npx wrangler secret put RATER_EMAILS` and enter your sign-in email (comma-separate several, e.g. friends who help rate). Signed in to that account, the header shows "Rate outfits", which opens `/rate`. Each photo there counts like any other image, so put raters on `UNLIMITED_IMAGE_EMAILS` too. Locally, add the line to `.dev.vars`.

### Accounts (email sign-in)

Sign-in uses a 6-digit code emailed to the visitor (no passwords). It needs Redis (above) plus:

1. Sign up at [resend.com](https://resend.com), add `myfashioninspo.com` as a domain (DNS records Resend shows) or use their `onboarding@resend.dev` sender while testing.
2. `npx wrangler secret put RESEND_API_KEY` and set `EMAIL_FROM` in `wrangler.jsonc` `vars` (e.g. `"MyFashionInspo <login@myfashioninspo.com>"`).

Locally without Resend, codes print to the dev-server console instead of emailing.

**Free images for new accounts:** the first sign-in adds 15 image credits to the new account (`SIGNUP_FREE_IMAGES` in `src/packs.ts`). They're given once per email, never expire, and share one balance with bought images, so they're used only after the day's free images run out. The header lists that balance as "extra images".

### Selling image packs (Stripe)

1. [stripe.com](https://stripe.com) → Developers → API keys → copy the **Secret key** (`sk_live_…`; use `sk_test_…` to test). `npx wrangler secret put STRIPE_SECRET_KEY`.
2. Dashboard → Developers → Webhooks → Add endpoint → `https://myfashioninspo.com/api/stripe-webhook`, event `checkout.session.completed` (plus `checkout.session.async_payment_succeeded`). Copy its **Signing secret** → `npx wrangler secret put STRIPE_WEBHOOK_SECRET`.
3. Redeploy. The "Buy images" button appears (it's hidden until `payments` is on), signed-in visitors get a Stripe checkout, and paid images land in their account — exactly once, verified by signature, and retried safely on webhook redelivery.

Locally: put the `sk_test_…` key in `.dev.vars` as `STRIPE_SECRET_KEY`, and for `STRIPE_WEBHOOK_SECRET` use the secret `stripe listen --forward-to localhost:5173/api/stripe-webhook` prints ([Stripe CLI](https://docs.stripe.com/stripe-cli)). Without the CLI, any placeholder value (`whsec_local`) still turns on the Buy button, and credits arrive anyway: the return from checkout confirms the payment directly. Test card `4242 4242 4242 4242`, any future date and CVC.

### Image reports

Run `node scripts/setup-reports.mjs` (works in PowerShell; no bash needed): it walks through creating the token, checks it with GitHub, saves it to `.dev.vars` and Cloudflare, and deploys. By hand:

1. GitHub → Settings → Developer settings → Fine-grained tokens → **Only select repositories** → this repo → Repository permissions → **Issues: Read and write**.
2. `npx wrangler secret put GITHUB_TOKEN`. `GITHUB_REPO` (`owner/repo`) is already set in `wrangler.jsonc` `vars`. Redeploy.
