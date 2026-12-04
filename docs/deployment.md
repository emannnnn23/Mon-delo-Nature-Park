# Deployment

How Mondelos Nature Park is built, deployed, rolled back and checked in production. Written for the developer and for whoever maintains the site later.

This page lists names only. Never write the value of a key, a deploy hook URL or a password in this repository, an issue or a chat. Menu labels in the Vercel, Supabase and GitHub dashboards move between releases; if one below does not match, look for the closest.

- Live site: https://mondelos-nature-park.vercel.app (the production domain, added in Vercel → **Settings → Domains**).
- `mon-delo-nature-park.vercel.app` is the project's original Vercel address. It should redirect to the primary domain above (set it in Vercel → **Settings → Domains**, on the original address choose **Edit → Redirect to Another Domain**); it is not used for `VITE_SITE_URL`, the Supabase URL settings or the smoke checks.
- Vercel project: `mon-delo-nature-park`, deployed from the `main` branch of the GitHub repository.
- Supabase project: the Mondelos production project (reference `xubuareezhdbqubizmtw`).

Admin accounts, sign-up settings and session settings are in [`admin-setup.md`](admin-setup.md). This page does not repeat them.

## 1. How the site is built

The site is static. `npm run build` turns the code into plain files in `build/client`, and Vercel serves those files. There is no server of our own: Supabase (database, login, photo storage) is the only back end, and the browser talks to it directly.

The build is `react-router build`, then `scripts/generate-sitemap.mjs` (writes `sitemap.xml` and `robots.txt`), then `scripts/inject-csp.mjs` (adds the content security policy). There is no `public/robots.txt`: it is generated from `VITE_SITE_URL`, so its `Sitemap:` line always matches the site address.

Public pages are pre-rendered with the content that was published at build time. When a visitor opens one, the browser fetches the live content and updates the page. So a change made in the admin shows on the public site straight away, without a rebuild. See section 4 for what does need a rebuild.

## 2. Environments

| Environment    | Where                                              | Supabase                                    | What differs                                                                                                                                                                                                                                                             |
| -------------- | -------------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Local**      | `npm run dev`, or `npm run build` on your machine  | Local stack from `supabase start` (port 55321) or none | Without Supabase variables the build uses placeholder content and still succeeds. Without `VITE_SITE_URL` the default address is used.                                                                                                                  |
| **Preview**    | Vercel builds of branches and pull requests        | Whatever the Preview variables point at     | Same as local: a missing variable does not stop the build, so a preview can show placeholder content. Do not judge content from a preview that has no Supabase variables.                                                                                                |
| **Production** | Vercel builds of `main` (and the daily rebuild)    | The production Supabase project             | Vercel sets `VERCEL_ENV=production`. The build then **fails** if `VITE_SUPABASE_URL` or `VITE_SUPABASE_ANON_KEY` is missing (placeholder content must never go live) or if `VITE_SITE_URL` is missing (the sitemap and canonical links would name the wrong host). |

A failed production build leaves the previous deployment live, so a bad configuration cannot take the site down.

## 3. Environment variables

Set these in Vercel → the project → **Settings → Environment Variables**, for **Production** and **Preview**. Changing a variable does not change a deployment that already exists: redeploy afterwards (section 5).

| Name                     | What it is                                                | Where the value comes from                                                                                                           |
| ------------------------ | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `VITE_SUPABASE_URL`      | Address of the Supabase project                           | Supabase Dashboard → the project → **Project Settings → API Keys**.                       |
| `VITE_SUPABASE_ANON_KEY` | The public (publishable) key. It is safe to ship in the site, because the database enforces access. | Supabase Dashboard → the project → **Project Settings → API Keys**. Use the publishable or anon key, **never** the service-role key. |
| `VITE_SITE_URL`          | The site's public address, with no trailing slash         | The Vercel address `https://mondelos-nature-park.vercel.app`, or the custom domain once there is one (section 9).                    |

Keep the same three names in a local `.env` (copy `.env.example`; never commit `.env`). A local `.env` is for the local Supabase stack, not for production keys.

## 4. The daily rebuild, and why

Content published after a build shows up live at once, because the browser fetches it. Three things come only from the build, so they go stale until the next one:

- the pre-rendered HTML of each page (what search engines and link previews see first),
- `sitemap.xml`, and
- pages for **new** attractions. An attraction added after the last build has no page of its own yet; it loads through the fallback and works, but it does not appear in the sitemap and link previews show the generic page until a rebuild.

So the workflow `.github/workflows/rebuild.yml` ("Daily rebuild") calls a Vercel deploy hook every day at 19:00 UTC, which is 03:00 in the Philippines. The hook makes Vercel build and deploy `main` again.

Setup, once (already done for this project):

1. Vercel → the project → **Settings → Git → Deploy Hooks**. Name `daily-rebuild`, branch `main`, **Create Hook**. Copy the URL (treat it as a password: anyone with it can trigger builds).
2. GitHub → the repository → **Settings → Secrets and variables → Actions → New repository secret**. Name `VERCEL_DEPLOY_HOOK_URL`, paste the URL.

If the secret is missing or empty the workflow fails with a message saying so (it never prints the URL). To rotate the hook, delete it in Vercel, create a new one and replace the secret.

To run it by hand: GitHub → the repository → **Actions → Daily rebuild → Run workflow**. A new deployment then appears in Vercel → **Deployments**.

## 5. Redeploying

- **Normal change:** merge a pull request into `main`. Vercel builds and deploys it by itself, and CI (`.github/workflows/ci.yml`) checks the code.
- **Content or variable change, no code change:** run the "Daily rebuild" workflow by hand (section 4), or in Vercel → **Deployments** → the latest deployment → **⋯ → Redeploy**. Untick "Use existing Build Cache" if you changed a variable.

## 6. Rolling back

If a deployment is bad:

1. Vercel → the project → **Deployments**.
2. Find the last good deployment, click **⋯ → Promote to Production** (on some versions: **Instant Rollback**).
3. Check the live site.

This switches the live site back at once and needs no build. After a rollback Vercel may stop pointing the live site at new deployments automatically; if it does, it says so on the Deployments page. Fix the problem on a branch and merge it, then promote the new deployment (or accept Vercel's prompt to turn automatic deploys back on). Rolling back never touches the database: if the bad change included a migration, deal with that separately (section 7).

## 7. Database changes

Code deploys and database changes are separate. A merge to `main` never changes the database.

The developer applies migrations from a machine with the repository, from the **repository root**:

1. Read the database password without it appearing on screen or in the shell history: run `read -s DBPW` on a line of its own, type the password, press Enter.
2. Run `npx supabase db push --db-url "<session pooler URL>"`, building the URL from the project's session pooler: host `aws-0-ap-northeast-2.pooler.supabase.com`, port `5432`, user `postgres.xubuareezhdbqubizmtw`, database `postgres`, and the password from `$DBPW`. This project needs the **IPv4 session pooler**: the direct database host is IPv6 only and often fails from home networks. The password is in the Supabase Dashboard → **Project Settings → Database** (reset it there if it is lost).
3. Never paste the password into a file, an issue, a chat or the command history. Close the terminal or `unset DBPW` afterwards.
4. Do the post-push checks in `admin-setup.md` section 7.

Rules that keep this safe:

- Migrations live in `supabase/migrations/`, one concern per file. Never edit a migration that has already been pushed; add a new one instead.
- Seed data (`supabase/seed.sql`) is run once in the Supabase **SQL Editor**, never twice, and never by `db push`.
- Test migrations locally first: `npx supabase db reset && npx supabase test db`, then `npx supabase db lint --level warning` (needs the local Supabase stack).
- Never run `supabase test db --remote`: its test helpers persist in the database.

Applying migrations automatically from CI is not set up. It is a possible later improvement.

## 8. Security Advisor

Supabase Dashboard → the project → **Advisors → Security Advisor**.

Result recorded at go-live: **0 errors, 4 warnings.** All four are accepted, and they are the same two functions each time they are reported (once for the anonymous role and once for signed-in users):

- `public.is_admin` is a security-definer function that anon and authenticated can run. It has to be: the public read policies call it to decide whether a visitor is an admin, and it checks a live sign-in session and an admin profile on every request.
- `public.submit_contact_message` is a security-definer function that anon and authenticated can run. It is the only way a visitor can write to the database: it validates the contact form and inserts one message.

Any other warning, or any error, needs a look before the next push. Run the advisor again after each database change.

## 9. Pitfall: the Vercel framework preset

When the project was imported, Vercel picked its **React Router** framework preset. That preset adds its own catch-all route for the app. It overrode the rewrites in `vercel.json`, so:

- unknown paths such as `/definitely-not-here` answered `200` with the app shell instead of the real 404 page, and
- `/discover/<a-new-slug>` answered `404` instead of loading through the fallback.

The fix is in `vercel.json`, so it survives a re-import or a changed project setting: `"framework": null`, `"buildCommand": "npm run build"` and `"outputDirectory": "build/client"`. The site is plain static files plus the rewrites for `/admin/*` and `/discover/:slug` to `/__spa-fallback` (the clean path: with `cleanUrls`, Vercel redirects `.html` paths, so a rewrite to `/__spa-fallback.html` ends in the 404 page). `scripts/vercel-headers.test.ts` fails if any of these keys is removed.

Do not install `@vercel/react-router` or switch the project to server-side rendering. If routing ever looks wrong again, check Vercel → **Settings → Build and Deployment** for a Framework Preset other than "Other", and make sure `vercel.json` still has the three keys above.

## 10. Custom domain

Optional, when the client supplies a domain. Checklist:

- [ ] Vercel → the project → **Settings → Domains → Add**, enter the domain, and add the DNS records Vercel shows at the client's domain provider.
- [ ] Wait until Vercel shows the domain as valid and HTTPS is issued.
- [ ] Vercel → **Settings → Environment Variables**: change `VITE_SITE_URL` (Production and Preview) to `https://<the domain>`.
- [ ] Supabase Dashboard → **Authentication → URL Configuration**: set the **Site URL** to `https://<the domain>`, and add `https://<the domain>/admin/**` to **Redirect URLs** (keep the vercel.app entry until the move is checked).
- [ ] Redeploy (section 5), untick the build cache. `robots.txt` and `sitemap.xml` are generated from `VITE_SITE_URL`, so they follow by themselves.
- [ ] Change the default in `scripts/site-url.mjs` (`DEFAULT_SITE_URL`), which is only used by builds with no `VITE_SITE_URL`, and the address at the top of this page.
- [ ] Open the new address over HTTPS and repeat rows 1 to 10 of the smoke checklist below.
- [ ] Optionally make the old vercel.app address redirect to the domain in Vercel → **Settings → Domains**.

## 11. Production smoke checklist

Run against the live address after the first deploy and after any change to routing, headers, the build or the Supabase settings. The Result and Date columns are filled in by whoever runs the check.

| #   | Check                                                                                                                                                                                                                                                                      | Result | Date |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ---- |
| 1   | `/`, `/discover`, `/gallery`, `/about` and `/visit` load over HTTPS with live content.                                                                                                                                                                                     |        |      |
| 2   | An unknown path returns the real 404: `curl -s -o /dev/null -w '%{http_code}' https://mondelos-nature-park.vercel.app/definitely-not-here` prints `404`.                                                                                                                    |        |      |
| 3   | `/admin` and `/discover/<a-new-slug>` (a slug with no pre-rendered page) load through the fallback and answer `200`.                                                                                                                                                       |        |      |
| 4   | Link preview: paste `https://mondelos-nature-park.vercel.app/discover/<slug>` into the Facebook Sharing Debugger (developers.facebook.com/tools/debug). The preview shows the attraction's title and image.                                                                |        |      |
| 5   | Sign-ups are disabled. The developer runs `curl -s -X POST "<project URL>/auth/v1/signup"` with the `apikey` header and a JSON body of a throwaway email and password; the answer must be an error saying sign-ups are disabled. Do not paste the key into any file.      |        |      |
| 6   | Admin login works. Edit a section in the admin, reload the public page, and the change shows without a rebuild.                                                                                                                                                            |        |      |
| 7   | Upload a photo from a phone (an iPhone if available: this checks the Safari JPEG fallback). It appears in the gallery or on the attraction.                                                                                                                               |        |      |
| 8   | Submit the contact form on `/visit`. The message appears in the admin inbox.                                                                                                                                                                                               |        |      |
| 9   | Response headers include `X-Content-Type-Options` and `frame-ancestors` (in `Content-Security-Policy`). The page source has the CSP meta tag, and the browser console shows no CSP errors.                                                                                  |        |      |
| 10  | `/robots.txt` and `/sitemap.xml` are served, and both name the live address.                                                                                                                                                                                               |        |      |
| 11  | Run **Actions → Daily rebuild → Run workflow** by hand. A new deployment appears in Vercel → **Deployments**.                                                                                                                                                              |        |      |
| 12  | Security Advisor shows 0 errors (section 8).                                                                                                                                                                                                                               |        |      |
