// A small static server that serves the built site the way Vercel does, for the
// Playwright smoke tests. `npx serve -s` is not used because it answers every
// path with index.html, which would hide real 404s and the SPA fallback.
//
//   node e2e/serve-build.mjs [buildDir=build/client] [port=4173]
//
// Routing, in Vercel's order (rules are read from vercel.json so they cannot
// drift):
//   1. `cleanUrls`: `/about.html` redirects to `/about`.
//   2. `trailingSlash: false`: `/about/` redirects to `/about`.
//   3. A file that exists: the path itself, `<path>.html` or `<path>/index.html`.
//   4. The first matching `rewrites` rule, answered with status 200.
//   5. Anything else: `404.html` with status 404.
// Every response also carries the `headers` rules whose source matches.
import { createReadStream, statSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

const REGEX_SPECIALS = /[.+?^${}|[\]\\]/g;

/**
 * Turns a vercel.json `source` pattern into a RegExp for a whole path. It
 * understands the three forms this project uses: `(regex)` groups, `:name`
 * (one path segment) and `:name*` (zero or more segments, so `/admin/:path*`
 * also matches `/admin`). Everything else is literal.
 */
export function sourceToRegExp(source) {
  let out = "";
  let i = 0;
  while (i < source.length) {
    const char = source[i];
    if (char === "(") {
      const end = source.indexOf(")", i);
      if (end === -1) throw new Error(`Unclosed group in source: ${source}`);
      out += source.slice(i, end + 1);
      i = end + 1;
    } else if (char === "/" && source[i + 1] === ":") {
      const name = /^:[A-Za-z_][A-Za-z0-9_]*/.exec(source.slice(i + 1));
      if (!name) throw new Error(`Bad parameter in source: ${source}`);
      const after = source[i + 1 + name[0].length];
      if (after === "*") {
        out += "(?:/.*)?";
        i += 2 + name[0].length;
      } else {
        out += "/[^/]+";
        i += 1 + name[0].length;
      }
    } else {
      out += char.replace(REGEX_SPECIALS, "\\$&");
      i += 1;
    }
  }
  return new RegExp(`^${out}$`);
}

/** The headers (as `[key, value]` pairs) whose `source` matches `pathname`. */
export function headersFor(pathname, config) {
  const out = [];
  for (const rule of config.headers ?? []) {
    if (!sourceToRegExp(rule.source).test(pathname)) continue;
    for (const { key, value } of rule.headers) out.push([key, value]);
  }
  return out;
}

/** The decoded path segments, or null when the path could escape the root. */
function safeSegments(pathname) {
  const segments = [];
  for (const raw of pathname.split("/")) {
    let segment;
    try {
      segment = decodeURIComponent(raw);
    } catch {
      return null;
    }
    if (
      segment.includes("/") ||
      segment.includes("\\") ||
      segment.includes("\0") ||
      segment === ".."
    ) {
      return null;
    }
    segments.push(segment);
  }
  return segments;
}

/**
 * Decides what to answer for `pathname` (the URL path without the query).
 *
 * `isFile(relativePath)` says whether the build has that file; `relativePath`
 * uses forward slashes and no leading slash, for example `about/index.html`.
 *
 * Returns one of
 *   { type: "redirect", location, status: 308 }
 *   { type: "file", file, status: 200 }
 *   { type: "notFound", file: "404.html", status: 404 }
 */
export function resolveRequest(pathname, config, isFile) {
  const notFound = { type: "notFound", file: "404.html", status: 404 };
  if (!pathname.startsWith("/")) return notFound;
  const segments = safeSegments(pathname);
  if (segments === null) return notFound;

  if (config.cleanUrls) {
    if (pathname.endsWith("/index.html")) {
      return redirect(pathname.slice(0, -"index.html".length) || "/");
    }
    if (pathname.endsWith(".html")) {
      return redirect(pathname.slice(0, -".html".length));
    }
  }
  if (config.trailingSlash === false && pathname !== "/") {
    if (pathname.endsWith("/")) return redirect(pathname.replace(/\/+$/, ""));
  }

  const relative = segments.filter(Boolean).join("/");
  const candidates =
    relative === ""
      ? ["index.html"]
      : [relative, `${relative}.html`, `${relative}/index.html`];
  for (const candidate of candidates) {
    if (isFile(candidate))
      return { type: "file", file: candidate, status: 200 };
  }

  for (const rule of config.rewrites ?? []) {
    if (!sourceToRegExp(rule.source).test(pathname)) continue;
    const destination = rule.destination.replace(/^\//, "");
    // With cleanUrls, Vercel does not serve a `.html` path directly (it
    // redirects it), so a rewrite to `/x.html` ends in the 404 page there.
    // Mirror that, and resolve the destination like any clean path.
    if (config.cleanUrls && destination.endsWith(".html")) return notFound;
    for (const candidate of [
      destination,
      `${destination}.html`,
      `${destination}/index.html`,
    ]) {
      if (isFile(candidate))
        return { type: "file", file: candidate, status: 200 };
    }
    return notFound;
  }
  return notFound;
}

function redirect(location) {
  return { type: "redirect", location, status: 308 };
}

/** Serves `buildDir` on `port`; resolves with the listening server. */
export function startServer({ buildDir, port, config }) {
  const root = resolve(buildDir);
  const isFile = (relativePath) => {
    const full = resolve(root, relativePath);
    if (full !== root && !full.startsWith(root + sep)) return false;
    try {
      return statSync(full).isFile();
    } catch {
      return false;
    }
  };

  const server = createServer((request, response) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
      response.writeHead(405, { Allow: "GET, HEAD" }).end();
      return;
    }
    const url = new URL(request.url ?? "/", "http://localhost");
    const result = resolveRequest(url.pathname, config, isFile);
    const headers = Object.create(null);
    for (const [key, value] of headersFor(url.pathname, config)) {
      headers[key] = value;
    }

    if (result.type === "redirect") {
      headers.Location = result.location + url.search;
      response.writeHead(result.status, headers).end();
      return;
    }
    if (!isFile(result.file)) {
      headers["Content-Type"] = "text/plain; charset=utf-8";
      response.writeHead(result.status, headers).end("Not found");
      return;
    }
    const full = resolve(root, result.file);
    headers["Content-Type"] =
      CONTENT_TYPES[extname(full)] ?? "application/octet-stream";
    headers["Content-Length"] = String(statSync(full).size);
    response.writeHead(result.status, headers);
    if (request.method === "HEAD") {
      response.end();
      return;
    }
    createReadStream(full).pipe(response);
  });

  return new Promise((resolveListening, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolveListening(server));
  });
}

async function main() {
  const { readFileSync } = await import("node:fs");
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const buildDir = process.argv[2] ?? join(repoRoot, "build", "client");
  const port = Number(process.argv[3] ?? process.env.PORT ?? 4173);
  const config = JSON.parse(
    readFileSync(join(repoRoot, "vercel.json"), "utf8"),
  );
  await startServer({ buildDir, port, config });
  console.log(`Serving ${buildDir} on http://127.0.0.1:${port}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
