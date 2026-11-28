import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useLayoutEffect } from "react";
import {
  Link,
  createRoutesStub,
  useLoaderData,
  useRevalidator,
} from "react-router";

import { dismissAllToasts } from "~/admin/components/Toast";
import { AdminLayout } from "~/admin/layouts/AdminLayout";
import { AttractionsListPage } from "~/admin/pages/AttractionsListPage";
import { GalleryPage } from "~/admin/pages/GalleryPage";
import { MessagesPage } from "~/admin/pages/MessagesPage";
import { deleteRow } from "~/services/admin/crud";
import type { MediaRow, Row } from "~/types/db-helpers";

import { shouldRevalidate as attractionsShouldRevalidate } from "./attractions";
import { shouldRevalidate as galleryShouldRevalidate } from "./gallery";
import * as layout from "./_layout";

vi.mock("~/services/admin/crud", () => ({
  deleteRow: vi.fn(),
  insertRow: vi.fn(),
  markConfirmed: vi.fn(),
  nextSortOrder: vi.fn(),
  setPublished: vi.fn(),
  saveOrder: vi.fn(),
  updateRow: vi.fn(),
}));

vi.mock("~/admin/components/MediaUploader", () => ({
  MediaUploader: () => null,
}));

// These tests render the pages under the real AdminLayout and the layout
// route's real `shouldRevalidate`, which is what the live admin does: a
// page-level test without the layout cannot see the layout's loader re-run
// and swap the page for the loading skeleton.

const WATERFALLS = "11111111-1111-4111-8111-111111111111";
const STAMP = "2026-11-23T00:00:00Z";

type Category = Row<"gallery_categories">;
type GalleryImage = Row<"gallery_images">;
type Attraction = Row<"attractions">;

const category: Category = {
  id: WATERFALLS,
  name: "Waterfalls",
  slug: "waterfalls",
  is_published: true,
  sort_order: 1,
  created_at: STAMP,
  updated_at: STAMP,
};

function photo(id: string, extra: Partial<GalleryImage> = {}): GalleryImage {
  return {
    id,
    media_id: "lagoon",
    category_id: null,
    caption: null,
    is_featured: false,
    is_published: true,
    sort_order: 1,
    is_sample: false,
    created_at: STAMP,
    updated_at: STAMP,
    ...extra,
  };
}

function attraction(id: string, extra: Partial<Attraction> = {}): Attraction {
  return {
    id,
    kind: "attraction",
    slug: `slug-${id}`,
    name: `Name ${id}`,
    summary: `Summary ${id}`,
    description: null,
    icon: null,
    cover_media_id: null,
    is_featured: false,
    is_published: true,
    sort_order: 1,
    is_sample: false,
    created_at: STAMP,
    updated_at: STAMP,
    ...extra,
  };
}

const lagoon: MediaRow = {
  id: "lagoon",
  storage_base_path: "2026/lagoon-abc123",
  alt_text: "Blue lagoon at sunrise",
  width: 3000,
  height: 2000,
  variants: { "480": "2026/lagoon-abc123-480.webp" },
  focal_x: 50,
  focal_y: 50,
  original_filename: "lagoon.jpg",
  created_at: STAMP,
  updated_at: STAMP,
};

type Counts = {
  layoutLoader: number;
  middleware: number;
  pageLoader: number;
  mounts: number;
  /** Lets the second messages load finish. */
  release: () => void;
};

function renderAdmin(initial: string) {
  const counts: Counts = {
    layoutLoader: 0,
    middleware: 0,
    pageLoader: 0,
    mounts: 0,
    release: () => {},
  };
  const gate = new Promise<void>((resolve) => {
    counts.release = resolve;
  });

  function Mounted({ children }: { children: React.ReactNode }) {
    useLayoutEffect(() => {
      counts.mounts += 1;
    }, []);
    return <>{children}</>;
  }

  function GalleryRoute() {
    const data = useLoaderData() as {
      images: GalleryImage[];
    };
    return (
      <Mounted>
        <GalleryPage
          categories={[category]}
          images={data.images}
          media={[lagoon]}
        />
      </Mounted>
    );
  }

  function AttractionsRoute() {
    const data = useLoaderData() as { rows: Attraction[] };
    return (
      <Mounted>
        <AttractionsListPage rows={data.rows} />
      </Mounted>
    );
  }

  function MessagesRoute() {
    const data = useLoaderData() as { status: string | null };
    return (
      <Mounted>
        <MessagesPage key={data.status ?? "all"} messages={[]} />
        <Link to="/admin/messages?status=new">New messages</Link>
      </Mounted>
    );
  }

  const Stub = createRoutesStub([
    {
      path: "/admin",
      middleware: [
        async (_args: unknown, next: () => Promise<unknown>) => {
          counts.middleware += 1;
          await next();
        },
      ] as never,
      loader: () => {
        counts.layoutLoader += 1;
        return { email: "owner@mondelos.test" };
      },
      shouldRevalidate: layout.shouldRevalidate,
      Component: () => <AdminLayout email="owner@mondelos.test" />,
      children: [
        {
          path: "gallery",
          loader: () => {
            counts.pageLoader += 1;
            return {
              images: [
                photo("a", { caption: "Mist", sort_order: 1 }),
                photo("b", {
                  caption: "Ridge",
                  sort_order: 2,
                  category_id: WATERFALLS,
                }),
                photo("c", { caption: "Loose", sort_order: 3 }),
              ],
            };
          },
          shouldRevalidate: galleryShouldRevalidate,
          Component: GalleryRoute,
        },
        {
          path: "attractions",
          loader: () => {
            counts.pageLoader += 1;
            return {
              rows: [
                attraction("a1", { name: "Beautiful Gardens", sort_order: 1 }),
                attraction("a2", { name: "Hilltop View", sort_order: 2 }),
                attraction("e1", {
                  kind: "experience",
                  name: "Guided Walks",
                  sort_order: 1,
                }),
              ],
            };
          },
          shouldRevalidate: attractionsShouldRevalidate,
          Component: AttractionsRoute,
        },
        {
          path: "messages",
          loader: async ({ request }: { request: Request }) => {
            counts.pageLoader += 1;
            // The first load is at once; a later one waits to be released.
            if (counts.pageLoader > 1) await gate;
            return {
              status: new URL(request.url).searchParams.get("status"),
            };
          },
          Component: MessagesRoute,
        },
        { path: "faqs", Component: () => <h1>FAQs page</h1> },
        {
          path: "retry",
          Component: function RetryRoute() {
            const revalidator = useRevalidator();
            return (
              <>
                <h1>Retry page</h1>
                <button
                  type="button"
                  onClick={() => void revalidator.revalidate()}
                >
                  Check again
                </button>
              </>
            );
          },
        },
      ],
    },
  ]);
  render(<Stub initialEntries={[initial]} />);
  return counts;
}

afterEach(() => {
  vi.mocked(deleteRow).mockReset();
  act(() => dismissAllToasts());
  sessionStorage.clear();
});

describe("the layout route's shouldRevalidate", () => {
  const args = (from: string, to: string, extra: object = {}) =>
    ({
      currentUrl: new URL(`http://localhost${from}`),
      nextUrl: new URL(`http://localhost${to}`),
      defaultShouldRevalidate: true,
      ...extra,
    }) as never;

  it("skips a change of the search part alone", () => {
    expect(
      layout.shouldRevalidate(args("/admin/gallery", "/admin/gallery?tab=x")),
    ).toBe(false);
  });

  it("keeps the default for a new page, a form submission or Retry", () => {
    expect(layout.shouldRevalidate(args("/admin/gallery", "/admin/faqs"))).toBe(
      true,
    );
    expect(
      layout.shouldRevalidate(
        args("/admin/gallery", "/admin/gallery?x=1", { formMethod: "POST" }),
      ),
    ).toBe(true);
    // revalidate() keeps the same address.
    expect(
      layout.shouldRevalidate(args("/admin/gallery?x=1", "/admin/gallery?x=1")),
    ).toBe(true);
  });
});

describe("a filter change under the real admin layout", () => {
  it("keeps the gallery mounted, warns about hidden unsaved captions and returns focus to the filter", async () => {
    const counts = renderAdmin("/admin/gallery");
    await screen.findByRole("heading", { name: "Gallery" });
    expect(counts.mounts).toBe(1);

    await userEvent.type(screen.getByLabelText("Caption for photo 3"), " end");
    await userEvent.selectOptions(
      screen.getByLabelText("Show photos in"),
      "Waterfalls",
    );

    // The page was not blanked, remounted or reloaded.
    expect(
      await screen.findByText(
        "Some photos with unsaved caption changes are hidden by the filter.",
      ),
    ).toBeInTheDocument();
    expect(counts.mounts).toBe(1);
    expect(counts.layoutLoader).toBe(1);
    expect(counts.pageLoader).toBe(1);
    expect(screen.queryByTestId("skeleton-row")).not.toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: "Show all photos" }),
    );
    // The address changes a moment later; the filter keeps focus throughout.
    await waitFor(() => {
      expect(screen.getByLabelText("Caption for photo 3")).toHaveValue(
        "Loose end",
      );
      expect(
        screen.queryByText(/hidden by the filter/),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByLabelText("Show photos in")).toHaveFocus();
    expect(counts.mounts).toBe(1);
  });

  it("does not bring back a photo deleted in this visit when the filter changes", async () => {
    vi.mocked(deleteRow).mockResolvedValue(undefined);
    const counts = renderAdmin("/admin/gallery");
    await screen.findByRole("heading", { name: "Gallery" });
    await userEvent.click(
      screen.getByRole("button", { name: "Delete photo 1" }),
    );
    await userEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Delete",
      }),
    );
    await waitFor(() =>
      expect(screen.queryByDisplayValue("Mist")).not.toBeInTheDocument(),
    );

    const filter = screen.getByLabelText("Show photos in");
    await userEvent.selectOptions(filter, "Waterfalls");
    await userEvent.selectOptions(filter, "All photos");

    expect(screen.queryByDisplayValue("Mist")).not.toBeInTheDocument();
    expect(screen.getByDisplayValue("Ridge")).toBeInTheDocument();
    expect(counts.mounts).toBe(1);
    expect(counts.pageLoader).toBe(1);
  });

  it("keeps the attractions list, with an item deleted in this visit, across a tab change", async () => {
    vi.mocked(deleteRow).mockResolvedValue(undefined);
    const counts = renderAdmin("/admin/attractions");
    await screen.findByRole("heading", { name: "Attractions" });
    await userEvent.click(
      screen.getByRole("button", { name: "Delete Hilltop View" }),
    );
    await userEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Delete",
      }),
    );
    await waitFor(() =>
      expect(screen.queryByText("Hilltop View")).not.toBeInTheDocument(),
    );

    await userEvent.click(screen.getByRole("tab", { name: "Experiences" }));
    expect(await screen.findByText("Guided Walks")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: "Attractions" }));

    expect(await screen.findByText("Beautiful Gardens")).toBeInTheDocument();
    expect(screen.queryByText("Hilltop View")).not.toBeInTheDocument();
    expect(counts.mounts).toBe(1);
    expect(counts.pageLoader).toBe(1);
    expect(counts.layoutLoader).toBe(1);
    expect(screen.queryByTestId("skeleton-row")).not.toBeInTheDocument();
  });

  it("still shows the list skeleton for a filter the loader depends on (messages ?status=)", async () => {
    const counts = renderAdmin("/admin/messages");
    await userEvent.click(
      await screen.findByRole("link", { name: "New messages" }),
    );
    // The page loader runs again (it reads ?status=) and the skeleton shows
    // while it does, as before.
    await waitFor(() =>
      expect(screen.getAllByTestId("skeleton-row")).toHaveLength(3),
    );
    expect(counts.pageLoader).toBe(2);
    await act(async () => counts.release());
    expect(
      await screen.findByRole("heading", { name: "Messages" }),
    ).toBeInTheDocument();
  });
});

describe("the guard under the real layout", () => {
  it("is run again by an explicit revalidate (Retry), together with the layout loader", async () => {
    const counts = renderAdmin("/admin/retry");
    await screen.findByRole("heading", { name: "Retry page" });
    const middleware = counts.middleware;
    const loader = counts.layoutLoader;
    await userEvent.click(screen.getByRole("button", { name: "Check again" }));
    await waitFor(() => expect(counts.layoutLoader).toBe(loader + 1));
    expect(counts.middleware).toBeGreaterThan(middleware);
  });

  it("runs on a move to another page", async () => {
    const counts = renderAdmin("/admin/gallery");
    await screen.findByRole("heading", { name: "Gallery" });
    const before = counts.middleware;
    const nav = screen.getAllByRole("navigation", { name: "Admin" })[0];
    await userEvent.click(within(nav).getByRole("link", { name: "FAQs" }));
    await screen.findByRole("heading", { name: "FAQs page" });
    expect(counts.middleware).toBeGreaterThan(before);
  });
});
