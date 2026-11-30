import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { build404Html, write404 } from "./write-404.mjs";

const NOINDEX = '<meta name="robots" content="noindex"/>';

const page = [
  '<!DOCTYPE html><html lang="en"><head><meta charSet="utf-8"/>',
  "<title>Page not found</title>",
  NOINDEX,
  '<link rel="modulepreload" href="/assets/a.js"/>',
  '<link rel="preload" href="/assets/f.woff2" as="font" type="font/woff2" crossorigin="anonymous"/>',
  '<link rel="stylesheet" href="/assets/root.css"/>',
  "</head><body>",
  '<header><a href="/">Home</a>',
  '<button type="button" aria-label="Open menu" aria-haspopup="dialog" aria-expanded="false" class="lg:hidden"><svg></svg></button></header>',
  '<main><h1>Page not found</h1><a href="/visit">Visit</a></main>',
  "<script>window.__ctx = {};</script>",
  '<script type="module" async="">import("/assets/b.js")</script>',
  "</body></html>",
].join("");

const count = (html: string, text: string) => html.split(text).length - 1;

describe("build404Html", () => {
  const out = build404Html(page);

  it("drops every script, inline or not", () => {
    expect(out).not.toMatch(/<script/i);
    expect(out).not.toContain("__ctx");
  });

  it("drops module preloads but keeps the stylesheet and the font preload", () => {
    expect(out).not.toContain("modulepreload");
    expect(out).toContain('<link rel="stylesheet" href="/assets/root.css"/>');
    expect(out).toContain('rel="preload" href="/assets/f.woff2"');
  });

  it("drops the menu button, which does nothing without scripts", () => {
    expect(out).not.toContain("<button");
    expect(out).not.toContain("Open menu");
  });

  it("keeps the content and plain links", () => {
    expect(out).toContain("<h1>Page not found</h1>");
    expect(out).toContain('<a href="/visit">Visit</a>');
  });

  it("keeps exactly one noindex tag", () => {
    expect(count(out, NOINDEX)).toBe(1);
  });

  it("adds the noindex tag when the page has none, and collapses duplicates", () => {
    expect(count(build404Html(page.replace(NOINDEX, "")), NOINDEX)).toBe(1);
    expect(
      count(build404Html(page.replace(NOINDEX, NOINDEX + NOINDEX)), NOINDEX),
    ).toBe(1);
  });

  it("is idempotent", () => {
    expect(build404Html(out)).toBe(out);
  });

  it("throws when the page has no <head>", () => {
    expect(() => build404Html("<p>hi</p>")).toThrow(/<head>/);
  });
});

describe("write404", () => {
  it("writes 404.html beside the pre-rendered 404 page and leaves that page alone", () => {
    const root = mkdtempSync(join(tmpdir(), "write404-"));
    mkdirSync(join(root, "404"));
    writeFileSync(join(root, "404", "index.html"), page);
    write404(root);
    expect(readFileSync(join(root, "404.html"), "utf8")).toBe(
      build404Html(page),
    );
    expect(readFileSync(join(root, "404", "index.html"), "utf8")).toBe(page);
  });

  it("fails clearly when the 404 page was not pre-rendered", () => {
    const root = mkdtempSync(join(tmpdir(), "write404-"));
    expect(() => write404(root)).toThrow(/404\/index\.html/);
  });
});
