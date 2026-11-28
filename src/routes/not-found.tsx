import { buildMeta, parkNameFromMatches, SITE_URL } from "~/lib/meta";
import { NotFoundContent } from "~/pages/NotFoundPage";

export function meta({
  matches,
}: {
  matches?: Parameters<typeof parkNameFromMatches>[0];
}) {
  // The robots noindex tag comes from NotFoundContent.
  const siteName = parkNameFromMatches(matches);
  return buildMeta({
    title: "Page not found",
    description: `This page could not be found at ${siteName}.`,
    siteName,
    path: "/404",
    siteUrl: SITE_URL,
  });
}

// No loader: this module backs both `/404` (pre-rendered) and the catch-all
// route, which no pre-render path matches. React Router rejects a `loader` on
// a route that is never pre-rendered when `ssr: false`.
export default function NotFound() {
  return <NotFoundContent />;
}
