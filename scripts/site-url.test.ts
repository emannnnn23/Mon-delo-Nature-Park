import { DEFAULT_SITE_URL, resolveSiteUrl } from "./site-url.mjs";

describe("site URL default", () => {
  it("is the production address of the site", () => {
    expect(DEFAULT_SITE_URL).toBe("https://mondelos-nature-park.vercel.app");
  });

  it("falls back to the default when nothing is configured", () => {
    expect(resolveSiteUrl(undefined)).toBe(DEFAULT_SITE_URL);
    expect(resolveSiteUrl("  ")).toBe(DEFAULT_SITE_URL);
  });

  it("uses the configured URL without trailing slashes", () => {
    expect(resolveSiteUrl(" https://example.org// ")).toBe(
      "https://example.org",
    );
  });
});
