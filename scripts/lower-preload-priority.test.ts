import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  lowerPreloadPriority,
  lowerPreloadPriorityInDir,
} from "./lower-preload-priority.mjs";

describe("lowerPreloadPriority", () => {
  it("marks module preloads low priority and leaves other links alone", () => {
    const html =
      '<head><link rel="preload" href="/f.woff2" as="font" type="font/woff2" crossorigin="anonymous"/>' +
      '<link rel="modulepreload" href="/assets/a.js"/>' +
      '<link rel="modulepreload" href="/assets/b.js">' +
      '<link rel="stylesheet" href="/assets/x.css"/></head>';
    const out = lowerPreloadPriority(html);
    expect(out).toContain(
      '<link rel="modulepreload" href="/assets/a.js" fetchpriority="low"/>',
    );
    expect(out).toContain(
      '<link rel="modulepreload" href="/assets/b.js" fetchpriority="low">',
    );
    expect(out).toContain(
      '<link rel="preload" href="/f.woff2" as="font" type="font/woff2" crossorigin="anonymous"/>',
    );
    expect(out).toContain('<link rel="stylesheet" href="/assets/x.css"/>');
  });

  it("keeps a priority that is already set, and is safe to run twice", () => {
    const html =
      '<link rel="modulepreload" href="/a.js" fetchPriority="high"/><link rel="modulepreload" href="/b.js"/>';
    const once = lowerPreloadPriority(html);
    expect(once).toContain('fetchPriority="high"/>');
    expect(once).toContain('href="/b.js" fetchpriority="low"/>');
    expect(lowerPreloadPriority(once)).toBe(once);
  });

  it("does not touch a page without module preloads", () => {
    const html = '<head><link rel="stylesheet" href="/x.css"/></head>';
    expect(lowerPreloadPriority(html)).toBe(html);
  });
});

describe("lowerPreloadPriorityInDir", () => {
  it("rewrites nested pages and counts only the ones that changed", () => {
    const dir = mkdtempSync(join(tmpdir(), "preloads-"));
    mkdirSync(join(dir, "visit"));
    writeFileSync(
      join(dir, "index.html"),
      '<head><link rel="modulepreload" href="/a.js"/></head>',
    );
    writeFileSync(
      join(dir, "visit", "index.html"),
      '<head><link rel="modulepreload" href="/b.js"/></head>',
    );
    writeFileSync(join(dir, "404.html"), "<head></head>");
    expect(lowerPreloadPriorityInDir(dir)).toBe(2);
    expect(readFileSync(join(dir, "visit", "index.html"), "utf8")).toContain(
      'fetchpriority="low"',
    );
    expect(lowerPreloadPriorityInDir(dir)).toBe(0);
  });
});
