/**
 * The park's current name. The live name comes from Settings (see
 * `parkNameFromMatches` in `meta.ts`); this is only the fallback when no
 * settings are available (error boundary, offline minimal chrome). Kept in a
 * module with no imports so the build config can load it.
 */
export const SITE_NAME = "Mondelos Nature Park";

/**
 * The name to show: the one from Settings, trimmed, or `SITE_NAME` when it is
 * missing or only whitespace (the database stores whatever was saved).
 */
export function displayParkName(name: string | null | undefined): string {
  return name?.trim() || SITE_NAME;
}
