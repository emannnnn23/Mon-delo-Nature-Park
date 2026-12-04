import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  headersFor,
  resolveRequest,
  sourceToRegExp,
  type VercelConfig,
} from "../../e2e/serve-build.mjs";

// vercel.json is read as a file, so this needs no build: the e2e server can
// never route differently from the rules Vercel gets.
const config = JSON.parse(
  readFileSync(join(process.cwd(), "vercel.json"), "utf8"),
) as VercelConfig;

// The shape of build/client after `npm run build`.
const FILES = new Set([
  "index.html",
  "404.html",
  "404/index.html",
  "__spa-fallback.html",
  "about/index.html",
  "about.data",
  "visit/index.html",
  "discover/index.html",
  "discover/hilltop-viewpoint/index.html",
  "assets/app-abc123.js",
  "robots.txt",
]);
const isFile = (path: string) => FILES.has(path);
const resolve = (path: string) => resolveRequest(path, config, isFile);

describe("resolveRequest", () => {
  it("serves the home page for /", () => {
    expect(resolve("/")).toEqual({
      type: "file",
      file: "index.html",
      status: 200,
    });
  });

  it("serves a pre-rendered directory page without the extension", () => {
    expect(resolve("/about")).toMatchObject({
      type: "file",
      file: "about/index.html",
    });
    expect(resolve("/discover/hilltop-viewpoint")).toMatchObject({
      file: "discover/hilltop-viewpoint/index.html",
    });
  });

  it("serves a file that exists as it is", () => {
    expect(resolve("/assets/app-abc123.js")).toMatchObject({
      file: "assets/app-abc123.js",
      status: 200,
    });
    expect(resolve("/about.data")).toMatchObject({ file: "about.data" });
    expect(resolve("/robots.txt")).toMatchObject({ file: "robots.txt" });
  });

  it("redirects .html URLs and trailing slashes (cleanUrls, no trailing slash)", () => {
    expect(resolve("/about.html")).toEqual({
      type: "redirect",
      location: "/about",
      status: 308,
    });
    expect(resolve("/index.html")).toMatchObject({ location: "/" });
    expect(resolve("/about/")).toMatchObject({
      type: "redirect",
      location: "/about",
    });
  });

  it("sends only /admin pages and /discover/:slug to the SPA fallback", () => {
    for (const path of [
      "/admin",
      "/admin/login",
      "/admin/pages/home",
      "/discover/not-a-real-place",
    ]) {
      expect(resolve(path)).toEqual({
        type: "file",
        file: "__spa-fallback.html",
        status: 200,
      });
    }
  });

  it("prefers a pre-rendered file over a rewrite", () => {
    expect(resolve("/discover/hilltop-viewpoint")).toMatchObject({
      file: "discover/hilltop-viewpoint/index.html",
    });
  });

  it("answers any other unknown path with the real 404 page", () => {
    for (const path of [
      "/definitely-not-here",
      "/discover/a/b",
      "/administrator",
      "/assets/missing.js",
      "/about/team",
    ]) {
      expect(resolve(path)).toEqual({
        type: "notFound",
        file: "404.html",
        status: 404,
      });
    }
  });

  it("never leaves the build directory", () => {
    for (const path of ["/%2e%2e/secret", "/a%2fb", "/%00", "/%E0%A4%A"]) {
      expect(resolve(path)).toMatchObject({ type: "notFound", status: 404 });
    }
  });

  it("treats a .html rewrite destination as missing under cleanUrls, as Vercel does", () => {
    // Vercel redirects /x.html to /x when cleanUrls is on, so a rewrite to
    // "/__spa-fallback.html" served the 404 page for every admin page in
    // production. The destination must be the clean path.
    const htmlDestination: VercelConfig = {
      ...config,
      rewrites: [
        { source: "/admin/:path*", destination: "/__spa-fallback.html" },
      ],
    };
    expect(resolveRequest("/admin", htmlDestination, isFile)).toMatchObject({
      type: "notFound",
      status: 404,
    });
    for (const rule of config.rewrites ?? []) {
      expect(rule.destination.endsWith(".html")).toBe(false);
    }
  });

  it("falls back to the 404 page when the rewrite target is missing", () => {
    expect(
      resolveRequest(
        "/admin",
        config,
        (path) => isFile(path) && path !== "__spa-fallback.html",
      ),
    ).toMatchObject({ type: "notFound", status: 404 });
  });
});

describe("headersFor", () => {
  const find = (path: string, key: string) =>
    headersFor(path, config).find(([name]) => name === key)?.[1];

  it("sends the global security headers on every path", () => {
    for (const path of ["/", "/about", "/admin/login", "/assets/a.js"]) {
      expect(find(path, "X-Content-Type-Options")).toBe("nosniff");
      expect(find(path, "Content-Security-Policy")).toBe(
        "frame-ancestors 'none'",
      );
    }
  });

  it("marks the admin pages noindex and nothing else", () => {
    expect(find("/admin", "X-Robots-Tag")).toBe("noindex, nofollow");
    expect(find("/admin/messages", "X-Robots-Tag")).toBe("noindex, nofollow");
    expect(find("/about", "X-Robots-Tag")).toBeUndefined();
    expect(find("/administrator", "X-Robots-Tag")).toBeUndefined();
  });

  it("caches only the hashed assets", () => {
    expect(find("/assets/app-abc123.js", "Cache-Control")).toBe(
      "public, max-age=31536000, immutable",
    );
    expect(find("/", "Cache-Control")).toBeUndefined();
  });
});

describe("sourceToRegExp", () => {
  it("treats :name* as zero or more segments and :name as one", () => {
    const star = sourceToRegExp("/admin/:path*");
    expect(star.test("/admin")).toBe(true);
    expect(star.test("/admin/a/b")).toBe(true);
    expect(star.test("/adminx")).toBe(false);
    const one = sourceToRegExp("/discover/:slug");
    expect(one.test("/discover/x")).toBe(true);
    expect(one.test("/discover")).toBe(false);
    expect(one.test("/discover/x/y")).toBe(false);
  });

  it("escapes literal regex characters", () => {
    expect(sourceToRegExp("/a.b").test("/axb")).toBe(false);
    expect(sourceToRegExp("/a.b").test("/a.b")).toBe(true);
  });
});
