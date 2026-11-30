import { expect, test, type Page } from "@playwright/test";

// Smoke tests for the built site. Each test runs in both projects (mobile and
// desktop). They need the local Supabase stack seeded by supabase/seed.sql and
// e2e/seed.sql, and a site built against it.

const NAV = [
  { label: "Home", path: "/" },
  { label: "Discover", path: "/discover" },
  { label: "Gallery", path: "/gallery" },
  { label: "About", path: "/about" },
  { label: "Visit Us", path: "/visit" },
] as const;

// Matches the `lg` breakpoint, where the header swaps the menu for a nav bar.
const isMobile = (page: Page) => (page.viewportSize()?.width ?? 0) < 1024;

// A click on a control the page has not hydrated yet does nothing, so actions
// that depend on scripts are retried until their effect shows.
const RETRY = { timeout: 15_000 };

async function openMobileMenu(page: Page) {
  const menu = page.getByRole("dialog", { name: "Main menu" });
  await expect(async () => {
    await page.getByRole("button", { name: "Open menu" }).click();
    await expect(menu).toBeVisible({ timeout: 1_000 });
  }).toPass(RETRY);
  return menu;
}

async function clickNavLink(page: Page, label: string) {
  if (isMobile(page)) {
    const menu = await openMobileMenu(page);
    await menu.getByRole("link", { name: label, exact: true }).click();
  } else {
    await page
      .getByRole("navigation", { name: "Main" })
      .getByRole("link", { name: label, exact: true })
      .click();
  }
}

test.describe("home", () => {
  test("shows the headline and the four sample experience cards", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Find Your Peace in Nature.",
    );

    // supabase/seed.sql seeds four experiences, all is_sample = true.
    const cards = page
      .getByRole("list", { name: "Experiences" })
      .getByRole("listitem");
    await expect(cards).toHaveCount(4);
    for (const card of await cards.all()) {
      await expect(card.getByText("Sample", { exact: true })).toBeVisible();
    }
  });
});

test.describe("navigation", () => {
  test("every link reaches a page with a single h1", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("h1")).toHaveCount(1);

    for (const { label, path } of NAV) {
      await clickNavLink(page, label);
      await expect(page).toHaveURL((url) => url.pathname === path);
      await expect(page.locator("h1")).toHaveCount(1);
    }
  });

  test("on a phone the menu opens, a link navigates and the menu closes", async ({
    page,
  }) => {
    test.skip(!isMobile(page), "The menu only exists below the lg breakpoint.");

    await page.goto("/");
    const menu = await openMobileMenu(page);
    await menu.getByRole("link", { name: "Gallery", exact: true }).click();

    await expect(page).toHaveURL((url) => url.pathname === "/gallery");
    await expect(menu).toHaveCount(0);
    await expect(page.locator("h1")).toHaveCount(1);
  });
});

test.describe("gallery", () => {
  test("a photo opens in a dialog and Escape closes it", async ({ page }) => {
    await page.goto("/gallery");
    const firstPhoto = page
      .getByRole("list", { name: "Photos" })
      .getByRole("button")
      .first();
    const viewer = page.getByRole("dialog", { name: "Image viewer" });

    await expect(async () => {
      await firstPhoto.click();
      await expect(viewer).toBeVisible({ timeout: 1_000 });
    }).toPass(RETRY);

    await page.keyboard.press("Escape");
    await expect(viewer).toHaveCount(0);
  });
});

test.describe("visit: contact form", () => {
  test("submitting empty shows errors", async ({ page }) => {
    await page.goto("/visit");
    // The button stays disabled until the page hydrates, so this waits for it.
    await page.getByRole("button", { name: "Send Message" }).click();

    const summary = page.getByRole("alert");
    await expect(summary).toContainText(
      "Please fix the following to send your message:",
    );
    for (const message of [
      "Please enter your full name.",
      "Please enter a valid email address.",
      "Please enter a subject.",
      "Please write a message of at least 10 characters.",
    ]) {
      await expect(summary.getByRole("link", { name: message })).toBeVisible();
    }
  });

  test("a valid message is sent and the 4th from one email is rate limited", async ({
    page,
  }, testInfo) => {
    // The rate limit is 3 messages per email per hour
    // (supabase/migrations/20261117000006_contact.sql), so the 4th is refused.
    // Each project uses its own address and the address is unique per run.
    const email = `e2e-${testInfo.project.name}-${Date.now()}@example.com`;

    await page.goto("/visit");
    const send = page.getByRole("button", { name: "Send Message" });
    const status = page.getByRole("status");

    async function submit(n: number) {
      await page
        .getByRole("textbox", { name: "Full name", exact: true })
        .fill("Playwright Tester");
      await page
        .getByRole("textbox", { name: "Email", exact: true })
        .fill(email);
      await page
        .getByRole("textbox", { name: "Subject", exact: true })
        .fill(`Smoke test ${n}`);
      await page
        .getByRole("textbox", { name: "Message", exact: true })
        .fill(`This is smoke test message number ${n}.`);
      await send.click();
    }

    // The form waits until 3 seconds after it appeared before it calls the
    // database (which silently drops anything faster), so the first success
    // can take that long to show.
    const sent = { timeout: 20_000 };
    for (const n of [1, 2, 3]) {
      await submit(n);
      await expect(status).toContainText("your message has been sent", sent);
    }

    await submit(4);
    await expect(status).toContainText("sent several messages recently", sent);
    await expect(status).not.toContainText("your message has been sent");
  });
});

test.describe("admin", () => {
  test("sends a signed-out visitor to the login page", async ({ page }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL((url) => url.pathname === "/admin/login");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign in");
  });

  test("wrong credentials show an error", async ({ page }) => {
    await page.goto("/admin/login");
    await page
      .getByRole("textbox", { name: "Email", exact: true })
      .fill("nobody@example.com");
    await page.getByLabel("Password", { exact: true }).fill("not-the-password");
    await page.getByRole("button", { name: "Sign in" }).click();

    // The password is checked by the local Supabase Auth API.
    await expect(page.getByText("Incorrect email or password.")).toBeVisible({
      timeout: 15_000,
    });
    await expect(page).toHaveURL((url) => url.pathname === "/admin/login");
  });
});

test.describe("unknown pages", () => {
  test("an unknown path gets the real 404 page and status", async ({
    page,
  }) => {
    const response = await page.goto("/definitely-not-here");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Page not found",
    );
  });

  test("an unknown attraction is answered by the SPA fallback", async ({
    page,
  }) => {
    // vercel.json rewrites /discover/:slug to the fallback page (status 200),
    // and the router then shows the not-found screen.
    const response = await page.goto("/discover/not-a-real-place");
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Page not found",
    );
  });
});
