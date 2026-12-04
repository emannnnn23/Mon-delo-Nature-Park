# Phase 5 screenshots

Full-page captures of the built site (`npm run build`, served by `node e2e/serve-build.mjs`) against the local Supabase stack, in system Chrome. The data is the seed plus one real photo (the park's hero photo, `public/images/hero/`) uploaded through the admin's own upload path, so the image variants are the ones production generates. The photo is the cover of "Hilltop Viewpoint" (focal point 58% / 55%) and the one published, featured Gallery photo (category Landscapes). Its alt text and caption describe what it shows. Two local test messages were sent through the contact form so the admin Messages list is not empty. Everything else is seed data (Sample tags included); there are no testimonials, announcements or FAQs.

WebP, each file at most 200 KB (quality lowered on the longest pages). Taken after the two `fix(ui)` commits of this task.

## Public pages (375, 768, 1024, 1440 px wide)

| Files                | Look at                                                                                                                                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `home-<w>.webp`      | Hero crop keeps the bay and hillside in view on a phone; header readable over the photo; Experience cards, Discover cards (one with the real photo), gallery strip, rating, Visit card, footer. |
| `discover-<w>.webp`  | Attraction cards (1 column, 3 columns from `lg`), the real cover next to the "Photo coming soon" tiles, Sample tags, Experiences.                                                               |
| `detail-<w>.webp`    | Attraction page hero with the real cover and its focal point; title and summary legible over the photo.                                                                                         |
| `gallery-<w>.webp`   | Category filter, the single real photo with its caption.                                                                                                                                        |
| `about-<w>.webp`     | Sample sections, spacing between the alternating bands.                                                                                                                                         |
| `visit-<w>.webp`     | Info and Maps card side by side from `lg`, contact form field layout.                                                                                                                            |
| `not-found-<w>.webp` | The 404 page under the header and footer.                                                                                                                                                       |

## Header and menus (375 and 1440 px)

| File                          | Look at                                                            |
| ----------------------------- | ------------------------------------------------------------------ |
| `home-scrolled-375.webp`      | Solid header after scrolling past the hero.                        |
| `home-scrolled-1440.webp`     | The same on desktop, with the nav and the "Plan Your Visit" pill.  |
| `menu-public-375.webp`        | Open mobile menu, all links at least 44 px tall.                   |
| `menu-admin-375.webp`         | Open admin menu on a phone.                                        |

## Admin (375 and 1440 px wide)

| Files                                | Look at                                                                                         |
| ------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `admin-dashboard-<w>.webp`           | Counters, Recent updates and Still missing; stacked on a phone, side by side on desktop.        |
| `admin-attractions-<w>.webp`         | List as stacked cards on a phone (toggle, order buttons, Edit and Delete all tappable).         |
| `admin-attraction-form-<w>.webp`     | Inputs full width with no clipping, icon picker wrapping, the real Main photo preview, Save.    |
| `admin-messages-<w>.webp`            | Message rows: name and subject keep the full width on a phone, status and date wrap below them. |

The desktop admin sidebar ends at the first screen height in these full-page images because it is fixed to the window; on the live page it stays in view.
