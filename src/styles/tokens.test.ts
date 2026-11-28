import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { contrastRatio } from "../utils/contrast";

const css = readFileSync(resolve(process.cwd(), "src/app.css"), "utf8");

const tokens = new Map<string, string>();
for (const match of css.matchAll(
  /--color-([a-z]+-\d+):\s*(#[0-9a-fA-F]{6})/g,
)) {
  tokens.set(match[1], match[2].toUpperCase());
}

function hexOf(name: string): string {
  const hex = tokens.get(name);
  if (!hex) throw new Error(`Missing token ${name}`);
  return hex;
}

const readmeTokens: Record<string, string> = {
  "forest-900": "#183F32",
  "forest-800": "#244B3A",
  "ivory-50": "#F8F5EC",
  "cream-100": "#EEE8D9",
  "gold-500": "#D6AA55",
  "earth-600": "#806B50",
  "earth-700": "#6E5B43",
  "ink-900": "#262923",
  "ink-600": "#66675F",
  "ink-500": "#77786F",
};

describe("design tokens", () => {
  it.each(Object.entries(readmeTokens))("defines %s as %s", (name, hex) => {
    expect(tokens.get(name)).toBe(hex);
  });

  it("defines exactly the 10 README tokens", () => {
    expect([...tokens.keys()].sort()).toEqual(Object.keys(readmeTokens).sort());
  });

  it("defines the serif and sans font stacks", () => {
    expect(css).toMatch(/--font-serif:\s*"Playfair Display"/);
    expect(css).toMatch(/--font-sans:\s*[^;]*"DM Sans Variable"/);
  });

  const pairs: [string, string][] = [
    ["ink-900", "ivory-50"],
    ["ink-600", "ivory-50"],
    ["ink-600", "cream-100"],
    ["earth-700", "cream-100"],
    ["earth-600", "ivory-50"],
    ["ivory-50", "forest-900"],
    ["gold-500", "forest-900"],
    ["ink-900", "gold-500"],
  ];

  it.each(pairs)("%s on %s meets WCAG AA (>= 4.5)", (fg, bg) => {
    const ratio = contrastRatio(hexOf(fg), hexOf(bg));
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });

  // The skip link shows a two-tone ring: a dark inner ring that stands out
  // against the ivory page and a light outer ring against the forest header.
  // Every colour it sits next to needs 3:1 (WCAG 2.2 non-text contrast).
  const ringPairs: [string, string][] = [
    ["ink-900", "gold-500"],
    ["ink-900", "ivory-50"],
    ["ivory-50", "forest-900"],
    ["ivory-50", "ink-900"],
  ];
  it.each(ringPairs)(
    "skip link ring: %s against %s is at least 3:1",
    (a, b) => {
      expect(contrastRatio(hexOf(a), hexOf(b))).toBeGreaterThanOrEqual(3);
    },
  );

  describe("surface and error tokens", () => {
    const plain = (name: string) =>
      css.match(new RegExp(`--color-${name}:\\s*([^;]+);`))?.[1].trim();

    it("defines card as the raised card surface", () => {
      expect(plain("card")).toBe("#fdfbf6");
    });

    it("defines error with the colour the error utilities had", () => {
      expect(plain("error")).toBe("oklch(50.5% 0.213 27.518)");
    });

    it("defines the two hill greens the light logo uses", () => {
      expect(plain("hill-mid")).toBe("#4f8a63");
      expect(plain("hill-light")).toBe("#7fb48c");
    });

    it("keeps error text readable on the ivory page and on white fields", () => {
      // error as sRGB hex (#C10007 is what the oklch value renders to).
      for (const bg of ["#F8F5EC", "#FFFFFF"]) {
        expect(contrastRatio("#C10007", bg)).toBeGreaterThanOrEqual(4.5);
      }
    });
  });

  describe("no hard-coded colours where a token exists", () => {
    const src = join(process.cwd(), "src");
    const read = (file: string) => readFileSync(join(src, file), "utf8");

    it.each([
      "components/attractions/AttractionCard.tsx",
      "components/attractions/ExperienceCard.tsx",
      "components/common/MapsCard.tsx",
      "components/common/Logo.tsx",
      "components/common/LeafDecor.tsx",
    ])("%s has no hex colour", (file) => {
      expect(read(file)).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    });

    it("uses the error token, not the red utilities, in every source file", () => {
      const offenders: string[] = [];
      const walk = (dir: string) => {
        for (const entry of readdirSync(join(src, dir), {
          withFileTypes: true,
        })) {
          const path = join(dir, entry.name);
          if (entry.isDirectory()) walk(path);
          else if (
            /\.tsx?$/.test(entry.name) &&
            !/\.test\.tsx?$/.test(entry.name) &&
            /\bred-\d{2,3}\b/.test(read(path))
          ) {
            offenders.push(path);
          }
        }
      };
      walk("");
      expect(offenders).toEqual([]);
    });
  });
});
