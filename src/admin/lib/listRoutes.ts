/**
 * The admin routes that are list pages, and so show the loading skeleton
 * (first load, navigation, retry). The one place that decides it: forms and
 * detail pages (`attractions/:id`, settings) and the dashboard are not here,
 * so they are never blanked by a skeleton.
 */
const ADMIN_LIST_ROUTES: RegExp[] = [
  /^\/admin\/pages\/[^/]+$/,
  /^\/admin\/attractions$/,
  /^\/admin\/gallery$/,
  /^\/admin\/testimonials$/,
  /^\/admin\/announcements$/,
  /^\/admin\/faqs$/,
  /^\/admin\/messages$/,
  /^\/admin\/media$/,
];

export function isAdminListPath(pathname: string): boolean {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return ADMIN_LIST_ROUTES.some((route) => route.test(path));
}

/**
 * The list pages whose loader reads the query string (Messages `?status=`),
 * so a change of the search alone loads different data. The other lists keep
 * their tabs and filters in the page itself: a search-only change there loads
 * nothing and must not blank or remount the page.
 */
const SEARCH_DEPENDENT_LIST_ROUTES: RegExp[] = [/^\/admin\/messages$/];

function trimmed(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
}

/**
 * Whether a navigation to a list page shows the loading skeleton. A move to
 * another list (or back from a form) does; so does a search-only change on a
 * list whose data depends on it. A search-only change anywhere else does not.
 */
export function showsListSkeleton(
  currentPathname: string,
  nextPathname: string,
): boolean {
  if (!isAdminListPath(nextPathname)) return false;
  if (trimmed(currentPathname) !== trimmed(nextPathname)) return true;
  return SEARCH_DEPENDENT_LIST_ROUTES.some((route) =>
    route.test(trimmed(nextPathname)),
  );
}
