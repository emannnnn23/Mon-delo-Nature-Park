import { isAdminListPath, showsListSkeleton } from "./listRoutes";

describe("isAdminListPath", () => {
  it("knows the list pages, with or without a trailing slash", () => {
    expect(isAdminListPath("/admin/gallery")).toBe(true);
    expect(isAdminListPath("/admin/faqs/")).toBe(true);
    expect(isAdminListPath("/admin/pages/home")).toBe(true);
    expect(isAdminListPath("/admin")).toBe(false);
    expect(isAdminListPath("/admin/attractions/new")).toBe(false);
    expect(isAdminListPath("/admin/settings")).toBe(false);
  });
});

describe("showsListSkeleton", () => {
  it("shows for a move to another list page", () => {
    expect(showsListSkeleton("/admin/gallery", "/admin/faqs")).toBe(true);
    expect(
      showsListSkeleton("/admin/attractions/a1", "/admin/attractions"),
    ).toBe(true);
    expect(showsListSkeleton("/admin/pages/home", "/admin/pages/about")).toBe(
      true,
    );
  });

  it("does not show for a move to a form or the dashboard", () => {
    expect(
      showsListSkeleton("/admin/attractions", "/admin/attractions/a1"),
    ).toBe(false);
    expect(showsListSkeleton("/admin/gallery", "/admin")).toBe(false);
  });

  it("does not show for a search-only change on a page that filters in itself", () => {
    expect(showsListSkeleton("/admin/gallery", "/admin/gallery")).toBe(false);
    expect(showsListSkeleton("/admin/attractions", "/admin/attractions")).toBe(
      false,
    );
    expect(showsListSkeleton("/admin/faqs/", "/admin/faqs")).toBe(false);
  });

  it("shows for a search-only change on a list whose loader reads the search (messages)", () => {
    expect(showsListSkeleton("/admin/messages", "/admin/messages")).toBe(true);
  });
});
