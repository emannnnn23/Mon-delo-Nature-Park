import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

// Tailwind's reset removes list bullets (`list-style: none`), and Safari with
// VoiceOver then stops announcing such a list as a list. An explicit role
// keeps "list, 5 items" for every public list. The admin is not public and
// has its own tests.
const SRC = join(process.cwd(), "src");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return entry.name === "admin" ? [] : sourceFiles(path);
    }
    return entry.name.endsWith(".tsx") && !entry.name.endsWith(".test.tsx")
      ? [path]
      : [];
  });
}

describe("public lists", () => {
  it('every <ul> and <ol> in the public pages and components has role="list"', () => {
    const missing: string[] = [];
    let found = 0;
    for (const file of sourceFiles(SRC)) {
      const text = readFileSync(file, "utf8");
      for (const match of text.matchAll(/<(ul|ol)\b([^>]*)>/g)) {
        found += 1;
        if (!/\brole="list"/.test(match[2])) {
          const line = text.slice(0, match.index).split("\n").length;
          missing.push(`${relative(SRC, file)}:${line}`);
        }
      }
    }
    // Control: the scan finds the lists it is meant to check.
    expect(found).toBeGreaterThan(8);
    expect(missing).toEqual([]);
  });
});
