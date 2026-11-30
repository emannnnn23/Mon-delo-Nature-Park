import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router";

import { placeholders } from "~/content/placeholders";
import type { SiteSettings } from "~/types/content";

import Visit from "./visit";

const submitContactMessage = vi.hoisted(() => vi.fn());
vi.mock("~/services/contact", () => ({ submitContactMessage }));

const loaderData = {
  sections: placeholders.sections.visit,
  faqs: placeholders.faqs,
};

// The page reads the park's settings from the layout route's data, so the test
// mounts it under a parent with the layout's route id, as the app does.
function renderVisit(settings: SiteSettings | null) {
  const props = { loaderData } as unknown as ComponentProps<typeof Visit>;
  const router = createMemoryRouter(
    [
      {
        id: "routes/_public",
        path: "/",
        loader: () => ({ settings, announcement: null, year: 2026 }),
        Component: Outlet,
        children: [{ path: "visit", element: <Visit {...props} /> }],
      },
    ],
    { initialEntries: ["/visit"] },
  );
  render(<RouterProvider router={router} />);
}

describe("Visit route settings", () => {
  it("shows the contact details from the layout's settings", async () => {
    renderVisit({
      ...placeholders.settings,
      phone: "+63 000 000 0000",
      email: "hello@example.com",
    });
    expect(
      await screen.findByRole("link", { name: /\+63 000 000 0000/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /hello@example\.com/ }),
    ).toBeInTheDocument();
  });

  it("shows no contact details when the layout has no settings", async () => {
    renderVisit(null);
    expect(
      await screen.findByRole("heading", { level: 1 }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /@/ })).toBeNull();
  });
});

describe("Visit route contact form", () => {
  it("sends the form through the contact service", async () => {
    submitContactMessage.mockResolvedValue("ok");
    const user = userEvent.setup();
    renderVisit(placeholders.settings);
    await user.type(await screen.findByLabelText(/full name/i), "Ana Reyes");
    await user.type(screen.getByLabelText(/email/i), "ana@example.com");
    await user.type(screen.getByLabelText(/subject/i), "A question");
    await user.type(
      screen.getByRole("textbox", { name: /^message/i }),
      "I would like to ask about visiting.",
    );
    await user.click(screen.getByRole("button", { name: /send message/i }));

    await waitFor(() => expect(submitContactMessage).toHaveBeenCalledTimes(1));
    expect(submitContactMessage.mock.calls[0][0]).toMatchObject({
      fullName: "Ana Reyes",
      email: "ana@example.com",
      honeypot: "",
    });
    expect(await screen.findByText(/thank you/i)).toBeInTheDocument();
  });
});
