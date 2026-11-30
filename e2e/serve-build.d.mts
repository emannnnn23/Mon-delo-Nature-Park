import type { Server } from "node:http";

export type VercelConfig = {
  cleanUrls?: boolean;
  trailingSlash?: boolean;
  rewrites?: { source: string; destination: string }[];
  headers?: {
    source: string;
    headers: { key: string; value: string }[];
  }[];
};

export type Resolution =
  | { type: "redirect"; location: string; status: 308 }
  | { type: "file"; file: string; status: 200 }
  | { type: "notFound"; file: "404.html"; status: 404 };

export function sourceToRegExp(source: string): RegExp;
export function headersFor(
  pathname: string,
  config: VercelConfig,
): [string, string][];
export function resolveRequest(
  pathname: string,
  config: VercelConfig,
  isFile: (relativePath: string) => boolean,
): Resolution;
export function startServer(options: {
  buildDir: string;
  port: number;
  config: VercelConfig;
}): Promise<Server>;
