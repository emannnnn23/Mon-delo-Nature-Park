import { readFileSync } from "node:fs";
import { join } from "node:path";

// vercel.json is read as a file, so unlike tests/build this needs no build and
// runs in the plain unit-test job.
type Header = { key: string; value: string };
const { headers, rewrites } = JSON.parse(
  readFileSync(join(process.cwd(), "vercel.json"), "utf8"),
) as {
  headers: { source: string; headers: Header[] }[];
  rewrites: { source: string; destination: string }[];
};

describe("vercel.json rewrites", () => {
  it("sends only the admin and attraction pages to the SPA fallback", () => {
    expect(rewrites).toEqual([
      { source: "/admin/:path*", destination: "/__spa-fallback.html" },
      { source: "/discover/:slug", destination: "/__spa-fallback.html" },
    ]);
  });

  it("has no catch-all, so any other unknown path gets the real 404 page", () => {
    for (const { source } of rewrites) {
      expect(source).not.toMatch(/\(\?!|\.\*/);
    }
  });
});

describe("vercel.json admin headers", () => {
  it.each(["/admin", "/admin/(.*)"])(
    "keeps %s out of search results",
    (source) => {
      const entry = headers.find((h) => h.source === source);
      expect(entry?.headers).toContainEqual({
        key: "X-Robots-Tag",
        value: "noindex, nofollow",
      });
    },
  );

  it("sends X-Robots-Tag for the admin only, so public pages stay indexable", () => {
    for (const entry of headers) {
      const sends = entry.headers.some((h) => h.key === "X-Robots-Tag");
      expect(sends).toBe(entry.source.startsWith("/admin"));
    }
  });

  it("still sends the security headers on every path", () => {
    const all = headers.find((h) => h.source === "/(.*)");
    expect(all?.headers.map((h) => h.key)).toEqual(
      expect.arrayContaining([
        "X-Content-Type-Options",
        "Referrer-Policy",
        "Permissions-Policy",
        "Content-Security-Policy",
      ]),
    );
  });
});
