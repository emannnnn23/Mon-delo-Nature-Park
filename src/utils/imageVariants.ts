type Variants = Record<number, string>;

function sortedWidths(variants: Variants): number[] {
  return Object.keys(variants)
    .map(Number)
    .sort((a, b) => a - b);
}

/** Builds a `srcset` value, widths ascending: `"<url> 480w, <url> 960w"`. */
export function buildSrcSet(
  variants: Variants,
  toUrl: (path: string) => string,
): string {
  return sortedWidths(variants)
    .map((width) => `${toUrl(variants[width])} ${width}w`)
    .join(", ");
}

/**
 * Picks the `src` for browsers that ignore `srcset`: the smallest variant at
 * or above `target`, otherwise the largest one. Returns "" for no variants.
 */
export function pickFallbackSrc(variants: Variants, target = 960): string {
  const widths = sortedWidths(variants);
  if (widths.length === 0) return "";
  const match = widths.find((width) => width >= target);
  return variants[match ?? widths[widths.length - 1]];
}

const round = (n: number) => Math.round(n * 10) / 10;

/**
 * One `sizes` length for a photo that fills a box with `object-fit: cover`
 * and a set height. A wide photo in a tall box is scaled by the box height,
 * so it renders much wider than the box (a 2.4:1 photo in a phone-sized hero
 * is about 2000px wide, with only a slice showing). `100vw` would pick a
 * variant a fraction of that size and show it blurry. This reports the
 * rendered width, the larger of the viewport width and `height * ratio`, so
 * the browser picks a variant with enough pixels.
 *
 * `vh` is the box height in `unit` (`vh` by default, or `svh`) and `minPx` an
 * optional floor in px, for a box with a `min-h-[560px]`.
 */
export function coverSizes(
  asset: { width: number; height: number },
  box: { vh: number; unit?: "vh" | "svh"; minPx?: number },
): string {
  if (asset.width <= 0 || asset.height <= 0) return "100vw";
  const ratio = asset.width / asset.height;
  const parts = ["100vw", `${round(box.vh * ratio)}${box.unit ?? "vh"}`];
  if (box.minPx) parts.push(`${round(box.minPx * ratio)}px`);
  return `max(${parts.join(", ")})`;
}
