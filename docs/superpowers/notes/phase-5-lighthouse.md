# Phase 5 Lighthouse results (mobile performance)

Every number on this page is **local (placeholder build)**: `npm run build` with no Supabase env (so the pages hold the placeholder snapshot and the browser makes no Supabase calls), served by `node e2e/serve-build.mjs` on 127.0.0.1:4173. Phase 5 Task 5 must re-measure on a Vercel deployment with the real content; that is the measurement to trust.

- Date: 2026-12-01
- Lighthouse 13.6.0 (`npx lighthouse@13.6.0`, released 2026-10-27), Chrome 152.0.7977.82 (headless, `--no-sandbox`)
- Command, once per page: `npx lighthouse@13.6.0 <url> --preset=perf --form-factor=mobile --output=json --quiet --chrome-flags="--headless=new --no-sandbox"` (Lighthouse's default simulated mobile throttling)
- Targets: LCP < 2.5 s, CLS < 0.1, Performance >= 90

## Why two columns

`e2e/serve-build.mjs` sends files uncompressed. Vercel sends brotli, so the same page weighs roughly a fifth as much there, and Lighthouse's simulated slow 4G is mostly a bandwidth test. So each page was measured twice, once as ruled (uncompressed) and once through a throwaway brotli proxy in front of the same server (scratch file, not committed, quality 5). The compressed column is the closer guide to Vercel. The local server also speaks HTTP/1.1 (six connections per host) where Vercel uses HTTP/2, which makes the many small script files look slower here than they will be there.

Lighthouse results move between runs on this machine (TBT especially). The home page measured three times before the change gave scores 83, 72 and 86 (TBT 340, 770 and 260 ms), so differences of a few points or about 150 ms of TBT are noise. The first-paint gain below is far outside that.

## Results

LCP is the hero heading's text on `/`, `/gallery` and `/discover` alike, so LCP equals FCP on all three. CLS was 0 on every run.

### As ruled: uncompressed local server

| Page        | Before: score / LCP / TBT | After: score / LCP / TBT |
| ----------- | ------------------------- | ------------------------ |
| `/`         | 81 / 3.5 s / 170 ms       | 76 / 3.4 s / 330 ms      |
| `/gallery`  | 84 / 3.4 s / 30 ms        | 88 / 3.0 s / 60 ms       |
| `/discover` | 89 / 3.0 s / 30 ms        | 89 / 3.0 s / 40 ms       |

### Compressed (brotli proxy, closer to Vercel)

| Page        | Before: score / LCP / TBT | After: score / LCP / TBT |
| ----------- | ------------------------- | ------------------------ |
| `/`         | 87 / 2.9 s / 170 ms       | 83 / 2.2 s / 520 ms      |
| `/gallery`  | 93 / 2.5 s / 90 ms        | 88 / 2.1 s / 380 ms      |
| `/discover` | 86 / 2.6 s / 310 ms       | 92 / 2.0 s / 280 ms      |

Speed Index after (compressed): 2.7 s, 2.1 s, 2.1 s. CLS 0 everywhere. `/visit` (not a required page) was measured once after the change, compressed: 76 / LCP 2.8 s / TBT 580 ms / CLS 0.

## Verdict against the targets

- **CLS < 0.1: pass** on every page and every run (0).
- **LCP < 2.5 s: pass on the compressed measurement** (2.2, 2.1, 2.0 s). Failed before the fix on `/` (2.9 s) and borderline on `/gallery` and `/discover`. **Not met on the uncompressed server** (3.0 to 3.4 s), which is a bandwidth artefact of that server, to be settled by Task 5. `/visit` (2.8 s) does not meet it locally either.
- **Performance >= 90: not met on `/` (83) or `/gallery` (88)**; met only on `/discover` (92) in the compressed run, and on none uncompressed. The remaining loss is Total Blocking Time (home 520 ms, gallery 380 ms), not paint: hydration of the page plus style and layout work, multiplied by Lighthouse's 4x CPU slowdown. TBT rose in these single runs; this is within the observed run-to-run noise (baseline `/` scored 83, 72 and 86) or an effect of the earlier first paint, which puts more of that work inside the FCP-to-interactive window that TBT counts. The score drops on `/` (87 to 83) and `/gallery` (93 to 88) in the compressed runs are within that noise, so they are not evidence of a regression; equally, the first-paint gain is the only change that is clearly outside it. None of this is a pass on the score target.

## What was changed

1. **Module preloads at low priority** (`scripts/lower-preload-priority.mjs`, run in `npm run build` before the CSP step). React Router puts about 35 `<link rel="modulepreload">` tags ahead of the stylesheet on the home page; they compete with the render-blocking CSS, the heading font and the hero photo. Marking them `fetchpriority="low"` keeps the parallel download for hydration. Home, compressed, same build: first paint 2.8 s (three runs, all 2.8) with normal-priority preloads; 2.0 s with no preloads at all (three runs: 2.0, 2.0, 2.1); 2.3, 3.2 and 2.2 s with low priority in a throwaway copy (one outlier), and 2.2 s in the final build. Low priority was chosen over removing the hints because removing them forces hydration to discover each chunk one import at a time.
2. **Lighter attraction lists.** Home and Discover cards only show the cover, but the list queries also embedded every gallery photo of every attraction. They now select the cover only; `getAttractionBySlug` still loads the photos for the detail page. No effect on Lighthouse here (the placeholder build makes no query); it removes a payload that grows with every photo the owner adds.
3. **Visit page no longer fetches the park settings a second time.** The layout already loads settings and the announcement for the header and footer; the Visit loader asked again. The page now reads the layout's settings, so `/visit` does two fewer queries on every load.

## Looked at and left alone

- **Hero photo weight.** Lighthouse suggests about 100 KB of savings on `hero-bay-960.webp` (119 KB). Re-encoding the photo at quality 60 to 75 only gets it to 90 to 105 KB, because it is already a compressed WebP, and the hero is not the LCP element (the heading is). Not worth lowering the photo quality.
- **`zod/mini`.** Only `/visit` and the admin load the 84 KB (24 KB gzip) validation chunk; none of the three measured pages does. Not a measured problem for the required pages, so no validation code was changed. `/visit` is the page to watch in Task 5 (its LCP was 2.8 s locally); if it still misses on Vercel, the chunk is the first suspect.
- **Map iframe and image `sizes`.** The map embed is already `loading="lazy"` and every responsive image already has `sizes`; the placeholder build has no map URL.
- **Fonts.** Only the heading face (Playfair 700) is preloaded; all faces use `font-display: swap`.

## For Task 5 (Vercel)

- Re-measure `/`, `/gallery`, `/discover` (and `/visit`) on the deployment with real content. Local runs cannot show the cost of the live Supabase refresh after hydration (the extra queries, the re-render when fresh data arrives, the 51 KB supabase-js chunk that every page loads once hydration starts); those are likely to add to TBT.
- If Performance stays under 90 because of TBT, the next levers are less work at hydration (smaller or deferred below-the-fold components) rather than more preload tuning.
