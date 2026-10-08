# My Fashion Inspo

A React + Vite app that generates one outfit at a time from your personal style systems, with an AI-generated photo of the look.

## What it does

- **Style profile** (all optional, saved in `localStorage`): color season (12 seasons), Kibbe type (13 IDs), Kitchener essence (7), aesthetic, and likes/dislikes.
- **Model size**: Thin (default), Midsize or Plus size, picked next to the occasion. It only changes the model in the photo, not the outfit.
- **Body Matrix (hidden for now)**: Ellie-Jean's width × length × shape system is built but switched off. `BODY_MATRIX_ENABLED` in `src/styleData.ts` turns it back on; a saved Body Matrix choice is kept meanwhile.
- **Aesthetic**: Old money, Dark academia, Cottagecore, Coastal, Y2K, Streetwear, Minimalist, Grunge, Boho, Preppy, Athleisure, Feminine. With several picked, each Generate focuses on the next one in turn.
- **Outfit generation** (`src/engine.ts`): picks a curated outfit recipe tagged with the focused aesthetic, then the garments, ranked against researched rules for your Kibbe type and essence. Body Matrix sets necklines, hems, layer lengths and shoe/bag shapes; Kibbe sets fabric; the color season sets the palette, with colors scored so they pair well (no near-miss hues, no muddy same-lightness pairs, shoes and bag matched). Recent pieces are rotated out so consecutive looks differ. Dislikes exclude garments; a liked piece replaces the matching garment. No double denim.
- **AI photo** (`src/catalog.ts`): a full-length lookbook image via Pollinations, with a Google Lens "find similar" link.
- **Styling rules**: each look lists the rules that shaped it.
- **Report a problem**: a link under each image opens a short form (what looks wrong + optional details). Each report becomes a GitHub issue labeled `image-report`, with the pieces, the full image prompt, the seed and a link that re-renders the same picture.

## Run

```bash
npm install
npm run dev   # → http://localhost:5173
```

## AI outfit photos

1. Create a key at [enter.pollinations.ai](https://enter.pollinations.ai)
2. Copy `.env.example` to `.env` and set `POLLINATIONS_KEY=sk_…`
3. Restart `npm run dev`. The `/gen-img` proxy adds the key as an `Authorization` header, so it never ships to the client bundle.

Images are generated on demand, one per click, so a look only costs credits when you ask for it.

## Architecture

| File | Role |
|---|---|
| `src/styleData.ts` | color seasons, Kibbe types (fabric + jeans guidance), essences, Body Matrix, styles, occasions |
| `src/stylingRules.ts` | researched rules per Kibbe type, essence, style and occasion (prefer/avoid words + readable summary) |
| `src/formulas.ts` | curated outfit recipes per occasion |
| `src/bodyMatrix.ts` | Body Matrix cut details, clash rules, hem/length retuning |
| `src/engine.ts` | seeded outfit generation and rule scoring |
| `src/catalog.ts` | AI image prompt + URL |
| `vite.config.ts` | `/gen-img` proxy to Pollinations (dev and `npm run preview`) |
| `api/gen-img.ts` + `vercel.json` | the same proxy in production, as a Vercel function |
| `src/imageReport.ts` | report problem types, validation and the GitHub issue text |
| `api/report-image.ts` | `POST /api/report-image`: files a report as a GitHub issue (also served by the dev server) |

## Deploy (Vercel)

1. `npx vercel` in the project folder: log in, accept the detected Vite settings.
2. Vercel dashboard → project → Settings → Environment Variables: add `POLLINATIONS_KEY` (Production), then `npx vercel --prod`.
3. Settings → Domains: add `myfashioninspo.com` and `www.myfashioninspo.com`, and create the DNS records Vercel shows at your domain registrar.

**Credit protection** (anyone who finds the site can generate images on your key):

- `api/gen-img.ts` only forwards image generation, with the model and size fixed server-side (keep them in sync with `src/catalog.ts`) and prompts capped at 2,000 characters. Successful renders are cached at the edge, so repeat views are free.
- Set a **Pollen budget** on the key at enter.pollinations.ai: when it runs out, images stop instead of draining your balance.
- Vercel → project → Firewall → New Rule: if Request Path starts with `/gen-img`, **Rate Limit** 10 requests per 60s per IP (the Hobby plan allows one rate-limit rule).

**Image reports** (the "Report a problem" link):

1. GitHub → Settings → Developer settings → **Fine-grained tokens** → Generate new token. Repository access: **Only select repositories** → this repo. Permissions → Repository → **Issues: Read and write**. Nothing else.
2. Vercel → Settings → Environment Variables (Production): `GITHUB_TOKEN` = the token, `GITHUB_REPO` = `owner/repo` (e.g. `feliciaj628/myfashioninspo`). Redeploy.
3. Optional, for local testing: add the same two lines to `.env`. Reports from localhost create real issues too.

Without the token the link still shows, and sending answers "Reporting is not set up on this site yet." Reports only accept the site's own image links and a fixed list of problem types, so the endpoint can't post arbitrary links. The token can only touch issues in this one repo, so a leak can't affect code or other repos; revoke it on GitHub if spam reports ever appear.
