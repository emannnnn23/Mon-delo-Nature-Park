/**
 * The park's current name. The live name comes from Settings (see
 * `parkNameFromMatches` in `meta.ts`); this is only the fallback when no
 * settings are available (error boundary, offline minimal chrome). Kept in a
 * module with no imports so the build config can load it.
 */
export const SITE_NAME = "Mondelos Nature Park";
