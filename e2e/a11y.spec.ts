import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Accessibility checks for the built site: an axe scan (WCAG 2.0/2.1 A and AA)
// of every page type, the landmark and heading structure, and keyboard-only
// checks on the home page, the mobile menu and the gallery viewer. Each test
// runs in both projects (mobile and desktop) unless it says otherwise.

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

// Matches the `lg` breakpoint, where the header swaps the menu for a nav bar.
const isMobile = (page: Page) => (page.viewportSize()?.width ?? 0) < 1024;

// An action that needs scripts is retried until its effect shows.
const RETRY = { timeout: 15_000 };

// The first attraction's page is found from the /discover page, so the test
// follows whatever content the build was made from.
async function firstAttractionPath(page: Page): Promise<string> {
  await page.goto("/discover");
  const href = await page
    .locator("main a[href^='/discover/']")
    .first()
    .getAttribute("href");
  expect(href, "/discover links to at least one attraction").toBeTruthy();
  return href as string;
}

// In CI the content the build was made from is seeded, so a test that needs a
// piece of it (a review, a photo) must fail when it is missing instead of
// skipping. Locally the build may use placeholder content, so it skips.
const IN_CI = Boolean(process.env.CI);

// Waits until React has taken over the page (hydrated nodes carry a
// `__reactFiber$...` key) and the network is quiet, so a scan sees the page a
// visitor uses and not the markup before scripts ran.
async function settled(page: Page) {
  await page.waitForFunction(() =>
    Array.from(document.body.querySelectorAll("*")).some((el) =>
      Object.keys(el).some((key) => key.startsWith("__reactFiber")),
    ),
  );
  await page.waitForLoadState("networkidle");
}

async function expectNoAxeViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(WCAG_TAGS)
    .analyze();
  expect(
    violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.map((n) => n.target.join(" ")),
    })),
  ).toEqual([]);
}

test.describe("axe scan and landmarks: public pages", () => {
  const pages = [
    { name: "home", path: "/" },
    { name: "discover", path: "/discover" },
    { name: "attraction", path: "first-attraction" },
    { name: "gallery", path: "/gallery" },
    { name: "about", path: "/about" },
    { name: "visit", path: "/visit" },
  ];

  for (const { name, path } of pages) {
    test(`${name}: no WCAG A/AA violations and the page landmarks`, async ({
      page,
    }) => {
      const target =
        path === "first-attraction" ? await firstAttractionPath(page) : path;
      await page.goto(target);
      await settled(page);

      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page.getByRole("banner")).toHaveCount(1);
      await expect(page.locator("nav").first()).toBeAttached();
      await expect(page.locator("main")).toHaveCount(1);
      await expect(page.getByRole("contentinfo")).toHaveCount(1);

      await expectNoAxeViolations(page);
    });
  }
});

test.describe("axe scan and landmarks: admin login", () => {
  // The login page sits outside the public layout, so it has its own h1 and a
  // main landmark but no site header, navigation or footer.
  test("no WCAG A/AA violations, one h1 and a main landmark", async ({
    page,
  }) => {
    await page.goto("/admin/login");
    await settled(page);
    // The page shows a spinner while it checks for a session; scan the form
    // (or, with no Supabase configured, its explanation), not the spinner.
    await expect(
      page
        .getByRole("textbox", { name: "Email", exact: true })
        .or(page.getByText(/isn.t configured on this site yet/)),
    ).toBeVisible();

    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("main")).toHaveCount(1);

    await expectNoAxeViolations(page);
  });
});

// True when the focused element has an indicator a person can see: an outline
// that is not none or transparent, or a box-shadow ring that appears only while
// it has focus (the same element, blurred, has no such shadow).
async function hasVisibleFocusIndicator(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return false;
    const shadowOf = (node: HTMLElement) => getComputedStyle(node).boxShadow;
    const style = getComputedStyle(el);
    const outlineShown =
      style.outlineStyle !== "none" &&
      parseFloat(style.outlineWidth) > 0 &&
      style.outlineColor !== "rgba(0, 0, 0, 0)" &&
      style.outlineColor !== "transparent";
    if (outlineShown) return true;
    const focusedShadow = shadowOf(el);
    if (focusedShadow === "none") return false;
    // Compare with the blurred state, then give focus back.
    el.blur();
    const blurredShadow = shadowOf(el);
    el.focus();
    return focusedShadow !== blurredShadow;
  });
}

async function describeFocus(page: Page): Promise<string> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el) return "(nothing)";
    const text = el.getAttribute("aria-label") ?? (el.textContent ?? "").trim();
    return `${el.tagName.toLowerCase()} "${text}"`;
  });
}

// Presses Tab, checks the focus indicator and says what has focus.
async function tabAndCheck(page: Page): Promise<string> {
  await page.keyboard.press("Tab");
  const described = await describeFocus(page);
  expect(
    await hasVisibleFocusIndicator(page),
    `${described} shows a focus indicator`,
  ).toBe(true);
  return described;
}

test.describe("keyboard: home page", () => {
  test("Tab reaches the skip link, the logo and the main nav in order, each with a visible focus ring", async ({
    page,
  }) => {
    test.skip(isMobile(page), "The main nav is only shown from lg.");

    await page.goto("/");
    await settled(page);

    const stops: string[] = [];
    for (let i = 0; i < 10; i += 1) stops.push(await tabAndCheck(page));

    expect(stops[0]).toBe('a "Skip to content"');
    // An announcement above the header, when there is one, adds a stop between
    // the skip link and the logo.
    const logo = stops.findIndex((stop) => /, home"$/.test(stop));
    expect(logo, `the logo link is among ${stops.join(" | ")}`).toBeGreaterThan(
      0,
    );
    expect(stops.slice(logo, logo + 6)).toEqual([
      stops[logo],
      'a "Home"',
      'a "Discover"',
      'a "Gallery"',
      'a "About"',
      'a "Visit Us"',
    ]);
  });

  test("the testimonial slider, including Pause and Play, works from the keyboard", async ({
    page,
  }) => {
    test.skip(isMobile(page), "Keyboard checks run in the desktop project.");

    await page.goto("/");
    await settled(page);
    const next = page.getByRole("button", { name: "Next review" });
    test.skip(
      !IN_CI && (await next.count()) === 0,
      "The build has no published reviews, so there is no slider to test (e2e/seed.sql adds two in CI).",
    );
    // In CI the two seeded reviews must be there.
    await expect(next).toBeVisible();

    const previous = page.getByRole("button", { name: "Previous review" });
    const dots = page.getByRole("button", { name: /^Show review \d+ of \d+$/ });
    const pause = page.getByRole("button", { name: "Pause", exact: true });
    const play = page.getByRole("button", { name: "Play", exact: true });
    const quote = page.locator("figure blockquote");
    const first = await quote.innerText();

    // Next review: Enter.
    await expect(async () => {
      await next.focus();
      expect(await hasVisibleFocusIndicator(page)).toBe(true);
      await page.keyboard.press("Enter");
      expect(await quote.innerText()).not.toBe(first);
    }).toPass(RETRY);

    // Previous review: Space.
    await previous.focus();
    expect(await hasVisibleFocusIndicator(page)).toBe(true);
    await page.keyboard.press("Space");
    await expect(quote).toHaveText(first);

    // A dot: Enter.
    await dots.nth(1).focus();
    expect(await hasVisibleFocusIndicator(page)).toBe(true);
    await expect(dots.nth(1)).not.toHaveAttribute("aria-current", "true");
    await page.keyboard.press("Enter");
    await expect(dots.nth(1)).toHaveAttribute("aria-current", "true");

    // Pause and Play toggle with Enter and Space.
    await pause.focus();
    expect(await hasVisibleFocusIndicator(page)).toBe(true);
    await page.keyboard.press("Enter");
    await expect(play).toBeVisible();
    await play.focus();
    expect(await hasVisibleFocusIndicator(page)).toBe(true);
    await page.keyboard.press("Space");
    await expect(pause).toBeVisible();
  });
});

test.describe("keyboard: mobile menu", () => {
  test("opens with Enter and closes with Escape, returning focus to the button", async ({
    page,
  }) => {
    test.skip(!isMobile(page), "The menu only exists below the lg breakpoint.");

    await page.goto("/");
    await settled(page);
    const button = page.getByRole("button", { name: "Open menu" });
    const menu = page.getByRole("dialog", { name: "Main menu" });

    await expect(async () => {
      await button.focus();
      expect(await hasVisibleFocusIndicator(page)).toBe(true);
      await page.keyboard.press("Enter");
      await expect(menu).toBeVisible({ timeout: 1_000 });
    }).toPass(RETRY);

    // Focus moves into the menu, and its controls show a focus ring.
    await expect(
      menu.getByRole("button", { name: "Close menu" }),
    ).toBeFocused();
    expect(await hasVisibleFocusIndicator(page)).toBe(true);
    await tabAndCheck(page);

    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(button).toBeFocused();
  });
});

test.describe("keyboard: gallery viewer", () => {
  test("a photo opens with Enter and Escape closes it, returning focus to the photo", async ({
    page,
  }) => {
    test.skip(isMobile(page), "Keyboard checks run in the desktop project.");

    await page.goto("/gallery");
    await settled(page);
    const firstPhoto = page
      .getByRole("list", { name: "Photos" })
      .getByRole("button")
      .first();
    test.skip(
      !IN_CI && (await firstPhoto.count()) === 0,
      "The build has no gallery photos, so there is no viewer to test (e2e/seed.sql adds one in CI).",
    );
    // In CI the seeded photo must be there.
    await expect(firstPhoto).toBeVisible();
    const viewer = page.getByRole("dialog", { name: "Image viewer" });

    await expect(async () => {
      await firstPhoto.focus();
      expect(await hasVisibleFocusIndicator(page)).toBe(true);
      await page.keyboard.press("Enter");
      await expect(viewer).toBeVisible({ timeout: 1_000 });
    }).toPass(RETRY);

    await expect(
      viewer.getByRole("button", { name: "Close image viewer" }),
    ).toBeFocused();
    expect(await hasVisibleFocusIndicator(page)).toBe(true);

    await page.keyboard.press("Escape");
    await expect(viewer).toHaveCount(0);
    await expect(firstPhoto).toBeFocused();
  });
});
