import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { hydrateRoot, type Root } from "react-dom/client";
import { Link, MemoryRouter, Outlet, createRoutesStub } from "react-router";
import { placeholders } from "../../content/placeholders";
import type { Announcement, SiteSettings } from "../../types/content";
import { AnnouncementStrip } from "./AnnouncementStrip";
import { PublicLayout } from "./PublicLayout";
import { SiteFooter } from "./SiteFooter";
import { NAV_LINKS, SiteHeader } from "./SiteHeader";

const settings: SiteSettings = placeholders.settings;
const PARK = settings.parkName;

function inRouter(ui: ReactNode, path = "/") {
  return render(<MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>);
}

describe("SiteHeader", () => {
  it("names the logo and the home link after the park", () => {
    inRouter(<SiteHeader overHero={false} parkName="Mondelos Eco Park" />);
    expect(
      screen.getByRole("link", { name: "Mondelos Eco Park, home" }),
    ).toHaveAttribute("href", "/");
    expect(
      screen.getByRole("img", { name: "Mondelos Eco Park" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("NATURE PARK")).toBeNull();
  });

  it("falls back to the built-in park name when the name is blank", () => {
    inRouter(<SiteHeader overHero={false} parkName="   " />);
    expect(
      screen.getByRole("link", { name: "Mondelos Nature Park, home" }),
    ).toHaveAttribute("href", "/");
  });

  it("renders the five nav links and a Plan Your Visit CTA to /visit", () => {
    inRouter(<SiteHeader overHero={false} parkName={PARK} />);
    const nav = screen.getByRole("navigation", { name: "Main" });
    for (const { label, to } of NAV_LINKS) {
      expect(within(nav).getByRole("link", { name: label })).toHaveAttribute(
        "href",
        to,
      );
    }
    expect(
      screen.getByRole("link", { name: /plan your visit/i }),
    ).toHaveAttribute("href", "/visit");
  });

  it("marks only the current page link with aria-current", () => {
    inRouter(<SiteHeader overHero={false} parkName={PARK} />, "/gallery");
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("link", { name: "Gallery" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(nav).getByRole("link", { name: "Home" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("pulls the page up under the bar only over a hero (overHero)", () => {
    const { unmount } = inRouter(<SiteHeader overHero parkName={PARK} />);
    expect(screen.getByRole("banner")).toHaveClass("-mb-20");
    unmount();
    inRouter(<SiteHeader overHero={false} parkName={PARK} />);
    expect(screen.getByRole("banner")).not.toHaveClass("-mb-20");
  });

  it("passes overHero from the layout to the header", () => {
    const Stub = createRoutesStub([
      {
        path: "/",
        Component: () => (
          <PublicLayout
            settings={settings}
            announcement={null}
            overHero
            year={2031}
          >
            <p>page</p>
          </PublicLayout>
        ),
      },
    ]);
    render(<Stub />);
    expect(screen.getByRole("banner")).toHaveClass("-mb-20");
  });

  it("is a dark surface", () => {
    inRouter(<SiteHeader overHero parkName={PARK} />);
    expect(screen.getByRole("banner")).toHaveAttribute("data-surface", "dark");
  });
});

describe("SiteHeader before the page is ready", () => {
  const header = (overHero: boolean) => (
    <MemoryRouter>
      <SiteHeader overHero={overHero} parkName={PARK} />
    </MemoryRouter>
  );
  const banner = (html: string) => {
    const match = html.match(/<header\b[^>]*class="([^"]*)"/);
    if (!match) throw new Error("no header in the markup");
    return match[1].split(/\s+/);
  };

  it("is not sticky over the hero in the pre-rendered markup, so it scrolls away with the hero", () => {
    const classes = banner(renderToString(header(true)));
    expect(classes).not.toContain("sticky");
    expect(classes).toContain("relative");
    // Same footprint as the sticky bar: 5rem tall, pulled up under the hero.
    expect(classes).toContain("h-20");
    expect(classes).toContain("-mb-20");
    expect(classes).toContain("bg-transparent");
  });

  it("is sticky and solid from the start on every other page", () => {
    const classes = banner(renderToString(header(false)));
    expect(classes).toContain("sticky");
    expect(classes).toContain("bg-forest-900");
    expect(classes).not.toContain("bg-transparent");
    expect(classes).not.toContain("-mb-20");
  });

  it("is never both sticky and transparent in the pre-rendered markup", () => {
    for (const overHero of [true, false]) {
      const classes = banner(renderToString(header(overHero)));
      expect(
        classes.includes("sticky") && classes.includes("bg-transparent"),
      ).toBe(false);
    }
  });

  it("hydrates over the hero without a mismatch, then becomes sticky and transparent", async () => {
    const html = renderToString(header(true));
    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.append(container);
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    let root!: Root;
    await act(async () => {
      root = hydrateRoot(container, header(true));
    });
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();

    const bar = within(container).getByRole("banner");
    expect(bar).toHaveClass("sticky", "bg-transparent", "-mb-20");
    expect(bar).not.toHaveClass("relative");
    act(() => root.unmount());
    container.remove();
  });

  it("switches to the solid bar after hydration when the page was already scrolled", async () => {
    const html = renderToString(header(true));
    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.append(container);
    vi.stubGlobal("scrollY", 300);
    let root!: Root;
    await act(async () => {
      root = hydrateRoot(container, header(true));
    });
    expect(within(container).getByRole("banner")).toHaveClass(
      "sticky",
      "bg-forest-900",
    );
    expect(within(container).getByRole("banner")).not.toHaveClass(
      "bg-transparent",
    );
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  it("never commits a sticky transparent bar when hydrating an already scrolled page, and the first switch does not fade", async () => {
    const html = renderToString(header(true));
    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.append(container);
    vi.stubGlobal("scrollY", 300);
    // Every class value the header had, in order: the old value of each
    // mutation, then the final one.
    const bar = container.querySelector("header") as HTMLElement;
    const seen: string[] = [];
    const observer = new MutationObserver((records) => {
      for (const record of records) seen.push(record.oldValue ?? "");
    });
    observer.observe(bar, {
      attributes: true,
      attributeFilter: ["class"],
      attributeOldValue: true,
    });
    let root!: Root;
    await act(async () => {
      root = hydrateRoot(container, header(true));
    });
    observer
      .takeRecords()
      .forEach((record) => seen.push(record.oldValue ?? ""));
    seen.push(bar.className);

    const states = seen.map((value) => value.split(/\s+/));
    for (const classes of states) {
      expect(
        classes.includes("sticky") && classes.includes("bg-transparent"),
        classes.join(" "),
      ).toBe(false);
    }
    // The first state that is sticky is already solid and has no fade.
    const firstSticky = states.find((classes) => classes.includes("sticky"));
    expect(firstSticky).toBeDefined();
    expect(firstSticky).toContain("bg-forest-900");
    expect(firstSticky).not.toContain("transition-colors");
    // Later colour changes do fade.
    await waitFor(() => expect(bar).toHaveClass("transition-colors"));

    observer.disconnect();
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  it("stays transparent at the top and turns solid once scrolled, once it is ready", () => {
    inRouter(<SiteHeader overHero parkName={PARK} />);
    const bar = screen.getByRole("banner");
    expect(bar).toHaveClass("sticky", "bg-transparent");
    vi.stubGlobal("scrollY", 100);
    fireEvent.scroll(window);
    expect(bar).toHaveClass("bg-forest-900");
    expect(bar).not.toHaveClass("bg-transparent");
    vi.stubGlobal("scrollY", 0);
    fireEvent.scroll(window);
    expect(bar).toHaveClass("bg-transparent");
    vi.unstubAllGlobals();
  });
});

describe("MobileMenu", () => {
  it("opens as a dialog with focus inside, and Escape restores focus", async () => {
    const user = userEvent.setup();
    inRouter(<SiteHeader overHero={false} parkName={PARK} />);
    const button = screen.getByRole("button", { name: /open menu/i });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(button);
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
    expect(
      within(dialog).getByRole("link", { name: /plan your visit/i }),
    ).toHaveAttribute("href", "/visit");

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it("keeps the dimmed backdrop clickable and closes the menu when it is clicked", async () => {
    const user = userEvent.setup();
    inRouter(<SiteHeader overHero={false} parkName={PARK} />);
    await user.click(screen.getByRole("button", { name: /open menu/i }));
    const dialog = screen.getByRole("dialog");
    const backdrop = dialog.previousElementSibling as HTMLElement;
    expect(backdrop).toHaveAttribute("aria-hidden", "true");
    // A browser ignores clicks on an inert element, so it must not be one.
    expect(backdrop.closest("[inert]")).toBeNull();
    await user.click(backdrop);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("keeps Tab focus inside the dialog", async () => {
    const user = userEvent.setup();
    inRouter(<SiteHeader overHero={false} parkName={PARK} />);
    await user.click(screen.getByRole("button", { name: /open menu/i }));
    const dialog = screen.getByRole("dialog");
    for (let i = 0; i < 12; i++) {
      await user.tab();
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
    for (let i = 0; i < 12; i++) {
      await user.tab({ shift: true });
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
  });

  it("closes from the close button and from a link click", async () => {
    const user = userEvent.setup();
    inRouter(<SiteHeader overHero={false} parkName={PARK} />);
    const button = screen.getByRole("button", { name: /open menu/i });

    await user.click(button);
    await user.click(screen.getByRole("button", { name: /close menu/i }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(button).toHaveFocus();

    await user.click(button);
    await user.click(
      within(screen.getByRole("dialog")).getByRole("link", { name: "About" }),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("locks body scroll while open and releases it on close", async () => {
    const user = userEvent.setup();
    inRouter(<SiteHeader overHero={false} parkName={PARK} />);
    await user.click(screen.getByRole("button", { name: /open menu/i }));
    expect(document.body.style.overflow).toBe("hidden");
    await user.keyboard("{Escape}");
    expect(document.body.style.overflow).toBe("");
  });
});

describe("SiteFooter", () => {
  it("shows a custom park name in the logo and the copyright", () => {
    inRouter(
      <SiteFooter
        settings={{ ...settings, parkName: "Mondelos Eco Park" }}
        year={2031}
      />,
    );
    expect(
      screen.getByText("© 2031 Mondelos Eco Park. All rights reserved."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "Mondelos Eco Park" }),
    ).toBeInTheDocument();
  });

  it("falls back to the built-in park name in the logo and copyright when the name is blank", () => {
    inRouter(
      <SiteFooter settings={{ ...settings, parkName: "  " }} year={2031} />,
    );
    expect(
      screen.getByText("© 2031 Mondelos Nature Park. All rights reserved."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "Mondelos Nature Park" }),
    ).toBeInTheDocument();
  });

  it("shows no tagline and no social link for whitespace-only values", () => {
    const { container } = inRouter(
      <SiteFooter
        settings={{
          ...settings,
          tagline: "   ",
          socials: {
            facebook: "  ",
            instagram: "\n",
            tiktok: null,
            youtube: null,
          },
        }}
        year={2031}
      />,
    );
    expect(container.querySelector("p.italic")).toBeNull();
    expect(screen.queryByRole("link", { name: "Facebook" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Instagram" })).toBeNull();
  });

  it("trims the tagline and the social links it uses", () => {
    inRouter(
      <SiteFooter
        settings={{
          ...settings,
          tagline: "  Rest easy. ",
          socials: {
            facebook: " https://facebook.com/x ",
            instagram: null,
            tiktok: null,
            youtube: null,
          },
        }}
        year={2031}
      />,
    );
    expect(screen.getByText("Rest easy.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Facebook" })).toHaveAttribute(
      "href",
      "https://facebook.com/x",
    );
  });

  it("has no tel: link when phone is null", () => {
    inRouter(
      <SiteFooter settings={{ ...settings, phone: null }} year={2031} />,
    );
    expect(document.querySelector('a[href^="tel:"]')).toBeNull();
  });

  it("shows contact details only when present", () => {
    inRouter(
      <SiteFooter
        settings={{ ...settings, phone: "+63 900 000 0000", email: "a@b.ph" }}
        year={2031}
      />,
    );
    expect(document.querySelector('a[href^="tel:"]')).not.toBeNull();
    expect(document.querySelector('a[href="mailto:a@b.ph"]')).not.toBeNull();
    expect(screen.getByText(settings.addressLine)).toBeInTheDocument();
  });

  it("shows only the social links that are set, with accessible names", () => {
    inRouter(
      <SiteFooter
        settings={{
          ...settings,
          socials: {
            facebook: "https://facebook.com/x",
            instagram: null,
            tiktok: "https://tiktok.com/@x",
            youtube: null,
          },
        }}
        year={2031}
      />,
    );
    const fb = screen.getByRole("link", { name: "Facebook" });
    expect(fb).toHaveAttribute("rel", "noopener noreferrer");
    expect(fb).toHaveAttribute("target", "_blank");
    expect(screen.getByRole("link", { name: "TikTok" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Instagram" })).toBeNull();
    expect(screen.queryByRole("link", { name: "YouTube" })).toBeNull();
  });

  it("shows no tagline when none is set, the configured one when set, and the year", () => {
    const { container, unmount } = inRouter(
      <SiteFooter settings={settings} year={2031} />,
    );
    expect(container.querySelector("p.italic")).toBeNull();
    expect(screen.queryByText(/Nature\. Relaxation/)).toBeNull();
    expect(
      screen.getByText("© 2031 Mondelos Nature Park. All rights reserved."),
    ).toBeInTheDocument();
    unmount();
    const empty = inRouter(
      <SiteFooter settings={{ ...settings, tagline: "" }} year={2031} />,
    );
    expect(empty.container.querySelector("p.italic")).toBeNull();
    empty.unmount();
    inRouter(
      <SiteFooter
        settings={{ ...settings, tagline: "Rest easy." }}
        year={2031}
      />,
    );
    expect(screen.getByText("Rest easy.")).toBeInTheDocument();
  });

  it("links the five nav items", () => {
    inRouter(<SiteFooter settings={settings} year={2031} />);
    const nav = screen.getByRole("navigation", { name: "Footer" });
    expect(within(nav).getAllByRole("link")).toHaveLength(NAV_LINKS.length);
  });
});

describe("AnnouncementStrip", () => {
  it("renders nothing for null", () => {
    const { container } = inRouter(<AnnouncementStrip announcement={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders the title and a link when linkHref is set", () => {
    const a: Announcement = {
      id: "1",
      title: "Trail closed Monday",
      body: null,
      linkLabel: "See details",
      linkHref: "/visit",
    };
    inRouter(<AnnouncementStrip announcement={a} />);
    expect(screen.getByText("Trail closed Monday")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See details" })).toHaveAttribute(
      "href",
      "/visit",
    );
  });

  function withHref(linkHref: string): Announcement {
    return {
      id: "1",
      title: "Notice",
      body: null,
      linkLabel: "More",
      linkHref,
    };
  }

  it("opens an https link as an external anchor in a new tab", () => {
    inRouter(
      <AnnouncementStrip announcement={withHref("https://example.org/a")} />,
    );
    const link = screen.getByRole("link", { name: "More" });
    expect(link).toHaveAttribute("href", "https://example.org/a");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link.getAttribute("rel")).toContain("noopener");
  });

  it.each(["/", "/visit", "/discover/garden-walk"])(
    "treats %s as an internal link",
    (href) => {
      inRouter(<AnnouncementStrip announcement={withHref(href)} />);
      const link = screen.getByRole("link", { name: "More" });
      expect(link).toHaveAttribute("href", href);
      expect(link).not.toHaveAttribute("target");
    },
  );

  it.each([
    "//evil.example/x",
    "/\\evil.example",
    "http://example.org",
    "javascript:alert(1)",
    "mailto:a@b.c",
    "visit",
  ])("renders no link for %s", (href) => {
    inRouter(<AnnouncementStrip announcement={withHref(href)} />);
    expect(screen.getByText("Notice")).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("renders no link without linkHref", () => {
    inRouter(
      <AnnouncementStrip
        announcement={{
          id: "1",
          title: "Hello",
          body: null,
          linkLabel: null,
          linkHref: null,
        }}
      />,
    );
    expect(screen.queryByRole("link")).toBeNull();
  });
});

describe("PublicLayout", () => {
  it("has a skip link to #main and a main landmark with that id", () => {
    // The layout reads the router's navigation state, so it needs a data router.
    const Stub = createRoutesStub([
      {
        path: "/",
        Component: () => (
          <PublicLayout
            settings={settings}
            announcement={null}
            overHero={false}
            year={2031}
          >
            <p>page</p>
          </PublicLayout>
        ),
      },
    ]);
    render(<Stub />);
    const skip = screen.getByRole("link", { name: "Skip to content" });
    expect(skip).toHaveAttribute("href", "#main");
    expect(screen.getByRole("main")).toHaveAttribute("id", "main");
    expect(screen.getByText("page")).toBeInTheDocument();
    expect(screen.getByRole("contentinfo")).toBeInTheDocument();
  });

  it("gives the skip link a two-tone focus ring that shows on the header and on the page", () => {
    const Stub = createRoutesStub([
      {
        path: "/",
        Component: () => (
          <PublicLayout
            settings={settings}
            announcement={null}
            overHero={false}
            year={2031}
          >
            <p>page</p>
          </PublicLayout>
        ),
      },
    ]);
    render(<Stub />);
    const skip = screen.getByRole("link", { name: "Skip to content" });
    // Dark inner ring (ink) and light outer ring (ivory), as box shadows.
    expect(skip.className).toContain(
      "focus-visible:shadow-[0_0_0_2px_var(--color-ink-900),0_0_0_5px_var(--color-ivory-50)]",
    );
    // A transparent outline stays for forced-colours mode.
    expect(skip).toHaveClass("focus-visible:outline-transparent");
  });

  it("passes the park name from settings to the header and the footer", () => {
    const Stub = createRoutesStub([
      {
        path: "/",
        Component: () => (
          <PublicLayout
            settings={{ ...settings, parkName: "Mondelos Eco Park" }}
            announcement={null}
            overHero={false}
            year={2031}
          >
            <p>page</p>
          </PublicLayout>
        ),
      },
    ]);
    render(<Stub />);
    expect(
      screen.getByRole("link", { name: "Mondelos Eco Park, home" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("© 2031 Mondelos Eco Park. All rights reserved."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Nature Park/i)).toBeNull();
  });

  function renderLayout(overHero = false) {
    const Stub = createRoutesStub([
      {
        path: "/",
        Component: () => (
          <PublicLayout
            settings={settings}
            announcement={null}
            overHero={overHero}
            year={2031}
          >
            <p>page</p>
          </PublicLayout>
        ),
      },
    ]);
    return render(<Stub />);
  }

  it("marks the header, the footer and the menu dialog as dark surfaces", async () => {
    const user = userEvent.setup();
    renderLayout();
    expect(screen.getByRole("banner")).toHaveAttribute("data-surface", "dark");
    expect(screen.getByRole("contentinfo")).toHaveAttribute(
      "data-surface",
      "dark",
    );
    expect(screen.getByRole("main")).not.toHaveAttribute("data-surface");
    await user.click(screen.getByRole("button", { name: /open menu/i }));
    expect(screen.getByRole("dialog")).toHaveAttribute("data-surface", "dark");
  });

  it("makes the page behind the mobile menu inert while it is open", async () => {
    const user = userEvent.setup();
    renderLayout();
    const button = screen.getByRole("button", { name: /open menu/i });
    await user.click(button);

    const main = screen.getByRole("main", { hidden: true });
    expect(main).toHaveAttribute("inert");
    expect(screen.getByRole("contentinfo", { hidden: true })).toHaveAttribute(
      "inert",
    );
    expect(screen.getByRole("dialog").closest("[inert]")).toBeNull();

    await user.keyboard("{Escape}");
    expect(document.querySelector("[inert]")).toBeNull();
    expect(button).toHaveFocus();
  });
});

describe("PublicLayout: focus after navigation", () => {
  function renderSite(withHeading = true) {
    const Stub = createRoutesStub([
      {
        path: "/",
        Component: () => (
          <PublicLayout
            settings={settings}
            announcement={null}
            overHero={false}
            year={2031}
          >
            <Outlet />
          </PublicLayout>
        ),
        children: [
          {
            index: true,
            Component: () => (
              <>
                <h1>Welcome</h1>
                <Link to="/about">Go to about</Link>
                <Link to="/plain">Go to plain</Link>
                <Link to="/about#team">Go to team</Link>
                <Link to="/?tab=2">Same page</Link>
              </>
            ),
          },
          {
            path: "about",
            Component: () => (
              <>
                {withHeading ? <h1>About us</h1> : null}
                <Link to="/">Back</Link>
              </>
            ),
          },
          { path: "plain", Component: () => <p>No heading here</p> },
        ],
      },
    ]);
    return render(<Stub />);
  }

  it("leaves focus alone on the first load", async () => {
    renderSite();
    await screen.findByRole("heading", { name: "Welcome" });
    expect(document.body).toHaveFocus();
  });

  it("moves focus to the new page's h1 after a client-side navigation", async () => {
    const user = userEvent.setup();
    renderSite();
    await user.click(await screen.findByRole("link", { name: "Go to about" }));
    const heading = await screen.findByRole("heading", { name: "About us" });
    await waitFor(() => expect(heading).toHaveFocus());
  });

  it("falls back to the main landmark when the page has no h1", async () => {
    const user = userEvent.setup();
    renderSite();
    await user.click(await screen.findByRole("link", { name: "Go to plain" }));
    await screen.findByText("No heading here");
    await waitFor(() => expect(screen.getByRole("main")).toHaveFocus());
  });

  it("does not steal focus when only the query string changes", async () => {
    const user = userEvent.setup();
    renderSite();
    const link = await screen.findByRole("link", { name: "Same page" });
    await user.click(link);
    expect(link).toHaveFocus();
  });
});
