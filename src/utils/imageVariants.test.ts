import { buildSrcSet, coverSizes, pickFallbackSrc } from "./imageVariants";

describe("coverSizes", () => {
  it("reports the width a wide photo renders at in a tall cover box", () => {
    expect(coverSizes({ width: 1947, height: 808 }, { vh: 60 })).toBe(
      "max(100vw, 144.6vh)",
    );
  });

  it("adds the minimum-height floor and a custom unit", () => {
    expect(
      coverSizes(
        { width: 1200, height: 800 },
        { vh: 100, unit: "svh", minPx: 560 },
      ),
    ).toBe("max(100vw, 150svh, 840px)");
  });

  it("falls back to 100vw for a photo with no size", () => {
    expect(coverSizes({ width: 0, height: 0 }, { vh: 60 })).toBe("100vw");
  });
});

describe("buildSrcSet", () => {
  it("orders widths ascending", () => {
    expect(buildSrcSet({ 960: "b", 480: "a" }, (p) => "/" + p)).toBe(
      "/a 480w, /b 960w",
    );
  });

  it("returns an empty string for no variants", () => {
    expect(buildSrcSet({}, (p) => p)).toBe("");
  });
});

describe("pickFallbackSrc", () => {
  it("picks the smallest width at or above the target", () => {
    expect(pickFallbackSrc({ 480: "a", 960: "b", 1600: "c" })).toBe("b");
    expect(pickFallbackSrc({ 480: "a", 1600: "c" })).toBe("c");
  });

  it("falls back to the largest width", () => {
    expect(pickFallbackSrc({ 480: "a" })).toBe("a");
    expect(pickFallbackSrc({ 480: "a", 640: "b" })).toBe("b");
  });

  it("honours a custom target", () => {
    expect(pickFallbackSrc({ 480: "a", 960: "b" }, 400)).toBe("a");
  });
});
