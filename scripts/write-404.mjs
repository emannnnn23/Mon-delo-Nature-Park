// Writes 404.html, the page the host serves with a real 404 status for every
// path that matches no file and no rewrite.
//
//   node scripts/write-404.mjs [buildDir=build/client]
//
// It is the pre-rendered /404 page without any script. Such a page is served
// for any URL depth, so it cannot hydrate (the router would see an unknown
// path), and a script-free page needs no CSP hashes. Run it before
// inject-csp.mjs so the policy meta is added to the finished file.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT = /<script\b[^>]*>[^]*?<\/script>/gi;
const MODULE_PRELOAD = /<link\b[^>]*\brel="modulepreload"[^>]*>/gi;
// The mobile-menu opener is the only interactive control the layout has.
// Without scripts it would do nothing, so it goes; the footer and the page's
// own buttons keep every route reachable with plain links.
const MENU_BUTTON =
  /<button\b[^>]*\baria-haspopup="dialog"[^>]*>[^]*?<\/button>/gi;
const NOINDEX = /<meta\s+name="robots"\s+content="noindex"\s*\/?>/gi;
const HEAD_CLOSE = /<\/head>/i;
const HEAD_OPEN = /<head(?:\s[^>]*)?>/i;

/** The script-free copy of the pre-rendered not-found page. */
export function build404Html(html) {
  if (!HEAD_OPEN.test(html)) {
    throw new Error("build404Html: the page has no <head> element");
  }
  let kept = 0;
  const page = html
    .replace(SCRIPT, "")
    .replace(MODULE_PRELOAD, "")
    .replace(MENU_BUTTON, "")
    // Exactly one noindex: keep the first, add one if the page had none.
    .replace(NOINDEX, (tag) => (kept++ === 0 ? tag : ""));
  return kept === 0
    ? page.replace(
        HEAD_CLOSE,
        () => '<meta name="robots" content="noindex"/></head>',
      )
    : page;
}

/** Writes `404.html` into `buildDir` from `404/index.html`; returns its path. */
export function write404(buildDir) {
  const source = join(buildDir, "404", "index.html");
  if (!existsSync(source)) {
    throw new Error(
      `write404: ${source} is missing. The not-found page must be pre-rendered (the "/404" path in react-router.config.ts).`,
    );
  }
  const target = join(buildDir, "404.html");
  writeFileSync(target, build404Html(readFileSync(source, "utf8")));
  return target;
}

function main() {
  const buildDir = process.argv[2] ?? "build/client";
  try {
    console.log(`404.html: ${write404(buildDir)}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
