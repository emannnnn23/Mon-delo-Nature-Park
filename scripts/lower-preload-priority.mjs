// Marks every module preload in the built pages as low priority.
//
//   node scripts/lower-preload-priority.mjs [buildDir=build/client]
//
// React Router lists a <link rel="modulepreload"> for each chunk the page will
// hydrate with (about 35 on the home page), ahead of the stylesheet. The
// pre-rendered HTML is readable without any script, so what the visitor waits
// for is the stylesheet, the heading font and the hero photo. On a slow
// connection the many preloads compete with those for bandwidth and delay the
// first paint (Lighthouse mobile, home page: first and largest contentful paint
// 2.8 s with them at normal priority, about 2.2 s at low priority; see
// docs/superpowers/notes/phase-5-lighthouse.md). `fetchpriority="low"` keeps
// the parallel download for hydration but lets the render-critical files go
// first.
// Run it before inject-csp.mjs; running it twice changes nothing.
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const MODULE_PRELOAD = /<link\b[^>]*\brel="modulepreload"[^>]*>/gi;
const HAS_PRIORITY = /\bfetchpriority\s*=/i;

/** Adds `fetchpriority="low"` to each module preload that has no priority yet. */
export function lowerPreloadPriority(html) {
  return html.replace(MODULE_PRELOAD, (tag) => {
    if (HAS_PRIORITY.test(tag)) return tag;
    return tag.replace(/\s*\/?>$/, (end) => ` fetchpriority="low"${end}`);
  });
}

function findHtmlFiles(dir, found = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) findHtmlFiles(full, found);
    else if (name.endsWith(".html")) found.push(full);
  }
  return found;
}

/** Rewrites every .html file under `buildDir`; returns how many changed. */
export function lowerPreloadPriorityInDir(buildDir) {
  let changed = 0;
  for (const file of findHtmlFiles(buildDir)) {
    const before = readFileSync(file, "utf8");
    const after = lowerPreloadPriority(before);
    if (after === before) continue;
    writeFileSync(file, after);
    changed += 1;
  }
  return changed;
}

function main() {
  const buildDir = process.argv[2] ?? "build/client";
  try {
    const count = lowerPreloadPriorityInDir(buildDir);
    console.log(`Preloads: ${count} pages with low-priority module preloads`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
