import type { MetaDescriptor } from "react-router";

import { placeholders } from "~/content/placeholders";
import * as about from "./about";
import * as discover from "./discover";
import * as detail from "./discover.$slug";
import * as gallery from "./gallery";
import * as home from "./home";
import * as notFound from "./not-found";
import * as visit from "./visit";

// The park name in every <title>, og:title and og:site_name comes from the
// public layout's settings, so a rebrand needs no code change.
const CUSTOM = "Mondelos Eco Park";
const matches = [
  { id: "root" },
  {
    id: "routes/_public",
    data: { settings: { parkName: CUSTOM, defaultOgImage: null } },
  },
];

type Meta = (args: never) => MetaDescriptor[];

const pages: [string, Meta, string][] = [
  ["discover", discover.meta as Meta, "Discover the Park"],
  ["visit", visit.meta as Meta, "Visit Us"],
  ["about", about.meta as Meta, "About the Park"],
  ["gallery", gallery.meta as Meta, "Gallery"],
  ["not found", notFound.meta as Meta, "Page not found"],
];

describe("route meta uses the park name from the layout", () => {
  it("names the home page after the park", () => {
    const tags = home.meta({
      loaderData: { sections: [] },
      matches,
    } as never);
    expect(tags).toContainEqual({ title: `${CUSTOM} — Kawayan, Biliran` });
    expect(tags).toContainEqual({ property: "og:site_name", content: CUSTOM });
    expect(tags).toContainEqual({
      name: "description",
      content: `${CUSTOM} in Kawayan, Biliran, Philippines.`,
    });
  });

  it.each(pages)("suffixes the %s title with the park name", (_n, meta, t) => {
    const tags = meta({ matches } as never);
    expect(tags).toContainEqual({ title: `${t} · ${CUSTOM}` });
    expect(tags).toContainEqual({
      property: "og:title",
      content: `${t} · ${CUSTOM}`,
    });
    expect(tags).toContainEqual({ property: "og:site_name", content: CUSTOM });
    expect(JSON.stringify(tags)).not.toContain("Mondelos Nature Park");
  });

  it("suffixes an attraction title with the park name", () => {
    const a = placeholders.attractions[0];
    const tags = detail.meta({
      params: { slug: a.slug },
      loaderData: { attraction: { ...a, cover: null } },
      matches,
    } as never);
    expect(tags).toContainEqual({ title: `${a.name} · ${CUSTOM}` });
    expect(tags).toContainEqual({ property: "og:site_name", content: CUSTOM });
  });

  it("falls back to the built-in name without layout data", () => {
    expect(gallery.meta({ matches: [] } as never)).toContainEqual({
      title: "Gallery · Mondelos Nature Park",
    });
    expect(home.meta({} as never)).toContainEqual({
      title: "Mondelos Nature Park — Kawayan, Biliran",
    });
    expect(
      detail.meta({ params: { slug: "x" }, loaderData: undefined }),
    ).toContainEqual({ title: "Page not found · Mondelos Nature Park" });
  });
});
