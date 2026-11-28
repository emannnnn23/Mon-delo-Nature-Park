import { useEffect, useRef, type RefObject } from "react";
import { useLocation } from "react-router";

/**
 * After a client-side move to another page, puts focus on that page's `h1`
 * (or on `main` when it has none), so keyboard and screen reader users start
 * at the new content instead of at a link that no longer exists. It does
 * nothing on the first load and when only the query string or hash changes.
 */
export function useFocusOnNavigation(mainRef: RefObject<HTMLElement | null>) {
  const { pathname } = useLocation();
  const previous = useRef(pathname);

  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    const main = mainRef.current;
    if (!main) return;
    const heading = main.querySelector<HTMLElement>("h1");
    if (heading && heading.tabIndex < 0) heading.tabIndex = -1;
    // The router restores or resets the scroll position itself.
    (heading ?? main).focus({ preventScroll: true });
  }, [pathname, mainRef]);
}
