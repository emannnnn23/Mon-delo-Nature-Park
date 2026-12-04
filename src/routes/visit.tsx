import { useRouteLoaderData } from "react-router";

import { placeholders } from "~/content/placeholders";
import { FALLBACK_SETTINGS } from "~/lib/fallbackChrome";
import {
  buildMeta,
  defaultShareImage,
  parkNameFromMatches,
  SITE_URL,
} from "~/lib/meta";
import { loadForBuild, loadForClient } from "~/lib/routeData";
import type { ContactSubmit } from "~/components/forms/ContactForm";
import { VisitPage } from "~/pages/VisitPage";
import type { SiteSettings } from "~/types/content";

import type { Route } from "./+types/visit";

export function meta({ matches }: Route.MetaArgs) {
  const siteName = parkNameFromMatches(matches);
  return buildMeta({
    title: "Visit Us",
    description: `Plan your visit to ${siteName} in Kawayan, Biliran.`,
    siteName,
    path: "/visit",
    image: defaultShareImage(matches),
    siteUrl: SITE_URL,
  });
}

// Shared by both loaders (`clientLoader` must never call the build-stripped
// `loader`). `import()` keeps supabase-js out of the initial page chunks.
async function liveVisit() {
  const { getVisitContent } = await import("~/services/content");
  return getVisitContent();
}

export function loader() {
  return loadForBuild(liveVisit, {
    sections: placeholders.sections.visit,
    faqs: placeholders.faqs,
  });
}

export function clientLoader({ serverLoader }: Route.ClientLoaderArgs) {
  return loadForClient(liveVisit, () => serverLoader());
}
clientLoader.hydrate = true as const;

// Loaded on submit so supabase-js stays out of the initial public chunks.
const sendContactMessage: ContactSubmit = async (input) => {
  const { submitContactMessage } = await import("~/services/contact");
  return submitContactMessage(input);
};

// The park's settings (address, contact details, hours, map) come from the
// layout route, which already fetches them for the header and footer, so this
// page does not ask the database for them a second time. The layout's data is
// in the pre-rendered page and in the first client render alike.
export default function Visit({ loaderData }: Route.ComponentProps) {
  const chrome = useRouteLoaderData<{ settings: SiteSettings }>(
    "routes/_public",
  );
  return (
    <VisitPage
      {...loaderData}
      settings={chrome?.settings ?? FALLBACK_SETTINGS}
      onSubmit={sendContactMessage}
    />
  );
}
