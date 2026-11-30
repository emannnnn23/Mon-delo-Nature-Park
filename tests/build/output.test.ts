// Checks the static site that `npm run build` writes. It needs an existing
// build/client folder, so it skips (with a message) where there is none, such
// as the unit-test job. The CI Build job runs it after the build.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const BUILD_DIR = join(process.cwd(), "build", "client");
const built = existsSync(join(BUILD_DIR, "index.html"));

// The CI Build job sets this, so a missing build there fails the run instead
// of skipping every check. The unit-test job has no build and leaves it unset.
if (!built && process.env.REQUIRE_BUILD_OUTPUT === "1") {
  throw new Error(
    "REQUIRE_BUILD_OUTPUT=1 but build/client/index.html is missing. Run `npm run build` first.",
  );
}

if (!built) {
  console.warn(
    "tests/build skipped: build/client/index.html not found. Run `npm run build` first.",
  );
}

const read = (file: string) => readFileSync(join(BUILD_DIR, file), "utf8");

const htmlFiles = (dir = ""): string[] =>
  readdirSync(join(BUILD_DIR, dir), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? htmlFiles(join(dir, e.name))
      : e.name.endsWith(".html")
        ? [join(dir, e.name)]
        : [],
  );

describe.skipIf(!built)("build output", () => {
  it("pre-renders the home page with its title, Open Graph tags and content", () => {
    const html = read("index.html");
    expect(html).toContain(
      "<title>Mondelos Nature Park — Kawayan, Biliran</title>",
    );
    expect(html).toContain('property="og:title"');
    expect(html).toContain("Find Your Peace");
  });

  it("names the site in og:site_name, matching the park name in the home title", () => {
    const html = read("index.html");
    const siteName = html.match(
      /<meta property="og:site_name" content="([^"]+)"/,
    )?.[1];
    expect(siteName).toBeTruthy();
    expect(html).toContain(`<title>${siteName} — Kawayan, Biliran</title>`);
    for (const file of htmlFiles()) {
      if (file === "__spa-fallback.html") continue;
      expect(read(file), file).toContain('<meta property="og:site_name"');
    }
  });

  describe("header before the page is ready", () => {
    const headerClasses = (file: string) => {
      const match = read(file).match(/<header\b[^>]*class="([^"]*)"/);
      if (!match) throw new Error(`${file}: no <header> with a class`);
      return match[1].split(/\s+/);
    };

    it("is not sticky and transparent together on any page, so it cannot float unreadable over the page", () => {
      for (const file of htmlFiles()) {
        if (file === "__spa-fallback.html") continue;
        const classes = headerClasses(file);
        expect(
          classes.includes("sticky") && classes.includes("bg-transparent"),
          file,
        ).toBe(false);
      }
    });

    it("scrolls away with the hero on the home page", () => {
      const classes = headerClasses("index.html");
      expect(classes).not.toContain("sticky");
      expect(classes).toContain("bg-transparent");
      expect(classes).toContain("-mb-20");
    });

    it("is sticky and solid from the start on the other pages", () => {
      for (const file of ["gallery/index.html", join("404", "index.html")]) {
        const classes = headerClasses(file);
        expect(classes, file).toContain("sticky");
        expect(classes, file).toContain("bg-forest-900");
      }
    });
  });

  it("writes only absolute og:image URLs", () => {
    for (const file of htmlFiles()) {
      for (const m of read(file).matchAll(
        /<meta property="og:image" content="([^"]*)"/g,
      )) {
        expect(m[1], file).toMatch(/^https?:\/\//);
      }
    }
  });

  it("writes the park JSON-LD into the home page without a rating", () => {
    const html = read("index.html");
    const match = html.match(
      /<script type="application\/ld\+json">([^]*?)<\/script>/,
    );
    if (!match) throw new Error("no JSON-LD script in index.html");
    const ld = JSON.parse(match[1]);
    expect(ld["@type"]).toBe("TouristAttraction");
    expect(ld.address.addressLocality).toBe("Kawayan");
    expect(ld).not.toHaveProperty("aggregateRating");
  });

  it("pre-renders the gallery page title", () => {
    expect(read("gallery/index.html")).toContain(
      "<title>Gallery · Mondelos Nature Park</title>",
    );
  });

  it("links the SVG favicon beside favicon.ico", () => {
    const html = read("index.html");
    expect(html).toContain('href="/favicon.svg"');
    expect(html).toContain('href="/favicon.ico"');
    expect(existsSync(join(BUILD_DIR, "favicon.svg"))).toBe(true);
  });

  describe("sitemap.xml", () => {
    const sitemap = () => read("sitemap.xml");

    it("lists the public pages with a home entry ending in a slash", () => {
      const xml = sitemap();
      expect(xml).toContain("/discover</loc>");
      expect(xml).toContain("/gallery</loc>");
      // The home entry, and only it, keeps the slash after the host.
      const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
      const home = locs.filter((loc) => new URL(loc).pathname === "/");
      expect(home).toHaveLength(1);
      expect(home[0]).toMatch(/^https?:\/\/[^/]+\/$/);
      for (const loc of locs.filter((loc) => loc !== home[0])) {
        expect(loc, "only the home entry ends in a slash").not.toMatch(/\/$/);
      }
      expect(xml).toMatch(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
    });

    it("leaves out the admin, 404 and SPA fallback pages", () => {
      const xml = sitemap();
      expect(xml).not.toContain("/admin");
      expect(xml).not.toContain("/404");
      expect(xml).not.toContain("__spa-fallback");
    });

    it("includes the pre-rendered attraction pages", () => {
      const xml = sitemap();
      expect(xml).toMatch(/\/discover\/[a-z0-9-]+<\/loc>/);
    });
  });

  it("robots.txt hides the admin and names the sitemap", () => {
    const robots = read("robots.txt");
    expect(robots).toContain("User-agent: *");
    expect(robots).toContain("Disallow: /admin");
    expect(robots).toMatch(/^Sitemap: https?:\/\/\S+\/sitemap\.xml$/m);
  });

  it("keeps the admin code out of the scripts the home page loads", () => {
    // The minifier drops component names, so `MediaLibraryPage` rarely
    // survives in a chunk. "Edit photo" is a UI string of that page that does.
    const markers = ["MediaLibraryPage", "Edit photo"];
    const containsAdmin = (text: string) =>
      markers.some((marker) => text.includes(marker));

    const assets = readdirSync(join(BUILD_DIR, "assets")).filter((f) =>
      f.endsWith(".js"),
    );
    // Control: the admin code is in the build, just in its own chunk. Without
    // this the check below could pass on a marker that no longer exists.
    expect(
      assets.some((file) => containsAdmin(read(`assets/${file}`))),
    ).toBe(true);

    const html = read("index.html");
    const scripts = [
      ...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.js)"/g),
    ].map((m) => m[1]);
    expect(scripts.length).toBeGreaterThan(0);
    for (const src of scripts) {
      expect(containsAdmin(read(src.slice(1))), src).toBe(false);
    }
  });

  describe("bundle rules", () => {
    const assets = () =>
      readdirSync(join(BUILD_DIR, "assets")).filter((f) => f.endsWith(".js"));

    it("keeps the placeholder content out of every script", () => {
      // Strings that exist only in src/content/placeholders.ts (the
      // build-time fallback of the loaders), which must never reach a client
      // chunk.
      const markers = ["sunset-spot", "Stroll through lush gardens"];
      const source = readFileSync(
        join(process.cwd(), "src", "content", "placeholders.ts"),
        "utf8",
      );
      for (const marker of markers) expect(source).toContain(marker);
      for (const file of assets()) {
        const text = read(`assets/${file}`);
        for (const marker of markers) {
          expect(text.includes(marker), `${file} contains "${marker}"`).toBe(
            false,
          );
        }
      }
    });

    it("keeps supabase-js out of the scripts the home page loads at start", () => {
      // The minifier keeps these class names (they appear in supabase-js
      // error messages and debug output).
      const markers = ["GoTrueClient", "PostgrestClient"];
      const hasSupabase = (text: string) =>
        markers.some((marker) => text.includes(marker));
      // Control: supabase-js is in the build, in a lazy chunk. Without this
      // the check below could pass on markers that no longer exist.
      expect(assets().some((f) => hasSupabase(read(`assets/${f}`)))).toBe(
        true,
      );

      const html = read("index.html");
      const initial = new Set<string>(
        [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.js)"/g)].map(
          (m) => m[1].slice(1),
        ),
      );
      expect(initial.size).toBeGreaterThan(0);
      // A chunk also loads the ones it imports statically.
      for (const file of initial) {
        const dir = file.slice(0, file.lastIndexOf("/") + 1);
        for (const m of read(file).matchAll(
          /(?:from|import)\s*"\.\/([^"]+\.js)"/g,
        )) {
          initial.add(dir + m[1]);
        }
      }
      for (const file of initial) {
        expect(hasSupabase(read(file)), file).toBe(false);
      }
    });
  });

  it("loads module preloads at low priority, behind the stylesheet and the fonts", () => {
    const html = read("index.html");
    const preloads = html.match(/<link\b[^>]*rel="modulepreload"[^>]*>/g) ?? [];
    expect(preloads.length).toBeGreaterThan(5);
    for (const tag of preloads) expect(tag).toContain('fetchpriority="low"');
    // The heading font and the hero photo keep their normal priority.
    expect(html).toMatch(/<link rel="preload" href="[^"]+\.woff2" as="font"/);
    expect(html).toMatch(
      /<link rel="preload" as="image"[^>]*fetchPriority="high"/,
    );
  });

  describe("404.html", () => {
    const html = () => read("404.html");

    it("is the not-found page", () => {
      expect(html()).toContain("Page not found");
      expect(html()).toMatch(/<h1[^>]*>Page not found<\/h1>/);
    });

    it("has no scripts and no module preloads, so nothing needs hydrating", () => {
      expect(html()).not.toContain("<script");
      expect(html()).not.toContain("modulepreload");
    });

    it("keeps the stylesheet", () => {
      expect(html()).toMatch(/<link rel="stylesheet" href="\/assets\/[^"]+\.css"/);
    });

    it("has exactly one noindex tag", () => {
      expect(html().match(/<meta name="robots" content="noindex"\/>/g)).toHaveLength(
        1,
      );
    });

    it("has one policy and no script hashes", () => {
      const metas =
        html().match(/<meta http-equiv="Content-Security-Policy" content="([^"]*)"/g) ?? [];
      expect(metas).toHaveLength(1);
      expect(metas[0]).not.toContain("sha256-");
      expect(metas[0]).toContain("script-src 'self';");
    });

    it("offers no menu button and only plain links", () => {
      expect(html()).not.toContain("<button");
      expect(html()).toMatch(/<a [^>]*href="\/visit"/);
    });
  });

  describe("Content-Security-Policy", () => {
    it("covers the home page, the SPA fallback and the 404 page", () => {
      const files = htmlFiles();
      expect(files).toContain("index.html");
      expect(files).toContain("__spa-fallback.html");
      expect(files).toContain(join("404", "index.html"));
      expect(files).toContain("404.html");
    });

    it("puts one policy right after the charset in <head> of every page, before any script, with every inline script hashed", () => {
      for (const file of htmlFiles()) {
        const html = read(file);
        const metas =
          html.match(/<meta http-equiv="Content-Security-Policy"/g) ?? [];
        expect(metas, file).toHaveLength(1);
        const head = html.match(
          /<head><meta charSet="utf-8"\/><meta http-equiv="Content-Security-Policy" content="([^"]*)"\/>/,
        );
        if (!head) {
          throw new Error(`${file}: policy not right after the charset meta`);
        }
        // 404.html has no script at all; every other page has some.
        if (file === "404.html") expect(html).not.toContain("<script");
        else {
          expect(html.indexOf("<script"), file).toBeGreaterThan(
            html.indexOf("Content-Security-Policy"),
          );
        }
        const csp = head[1];
        expect(csp, file).toContain(
          file === "404.html" ? "script-src 'self';" : "script-src 'self' ",
        );
        for (const m of html.matchAll(/<script\b([^>]*)>([^]*?)<\/script>/g)) {
          if (/\bsrc\s*=/.test(m[1])) continue;
          const hash = `'sha256-${createHash("sha256").update(m[2]).digest("base64")}'`;
          expect(csp, `${file}: ${hash}`).toContain(hash);
        }
      }
    });
  });

  describe("vercel.json", () => {
    type VercelConfig = {
      rewrites: { source: string; destination: string }[];
      headers: { source: string; headers: { key: string; value: string }[] }[];
      cleanUrls: boolean;
      trailingSlash: boolean;
    };
    const config = () =>
      JSON.parse(
        readFileSync(join(process.cwd(), "vercel.json"), "utf8"),
      ) as VercelConfig;

    it("denies framing and sets the security headers on every path", () => {
      const all = config().headers.find((h) => h.source === "/(.*)");
      const values = Object.fromEntries(
        (all?.headers ?? []).map((h) => [h.key, h.value]),
      );
      expect(values["Content-Security-Policy"]).toBe("frame-ancestors 'none'");
      expect(values["X-Content-Type-Options"]).toBe("nosniff");
      expect(values["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
      expect(values["Permissions-Policy"]).toBe(
        "camera=(), microphone=(), geolocation=()",
      );
    });

    it("tells search engines not to index or follow the admin, with and without a sub-path", () => {
      const { headers } = config();
      for (const source of ["/admin", "/admin/(.*)"]) {
        const entry = headers.find((h) => h.source === source);
        expect(entry?.headers).toContainEqual({
          key: "X-Robots-Tag",
          value: "noindex, nofollow",
        });
      }
    });

    it("sends X-Robots-Tag for the admin only", () => {
      for (const entry of config().headers) {
        const sends = entry.headers.some((h) => h.key === "X-Robots-Tag");
        expect(sends).toBe(entry.source.startsWith("/admin"));
      }
    });

    it("caches hashed assets for a year", () => {
      const assets = config().headers.find((h) => h.source === "/assets/(.*)");
      expect(assets?.headers).toContainEqual({
        key: "Cache-Control",
        value: "public, max-age=31536000, immutable",
      });
    });

    it("rewrites the admin and attraction pages to the SPA fallback file that exists", () => {
      const { rewrites } = config();
      const sources = rewrites.map((r) => r.source);
      expect(sources).toContain("/admin/:path*");
      expect(sources).toContain("/discover/:slug");
      for (const r of rewrites) {
        expect(r.destination).toBe("/__spa-fallback.html");
      }
      expect(existsSync(join(BUILD_DIR, "__spa-fallback.html"))).toBe(true);
    });

    it("has no catch-all rewrite, so other unknown pages get 404.html with a real 404", () => {
      const { rewrites } = config();
      expect(rewrites.map((r) => r.source)).toEqual([
        "/admin/:path*",
        "/discover/:slug",
      ]);
    });

    it("pre-renders the not-found page with one noindex tag", () => {
      const html = read("404/index.html");
      expect(html.match(/<meta name="robots" content="noindex"\/>/g)).toHaveLength(
        1,
      );
    });

    it("uses clean URLs without trailing slashes", () => {
      expect(config().cleanUrls).toBe(true);
      expect(config().trailingSlash).toBe(false);
    });
  });
});
