import { useEffect, useId, useRef } from "react";
import { useLocation, useRevalidator, useRouteError } from "react-router";

import { Button } from "~/components/common/Button";
import { useLogRouteError } from "~/hooks/useLogRouteError";
import { toFriendlyError } from "~/services/admin/errors";

import { focusPageHeading } from "../lib/focusPageHeading";
import { isAdminListPath } from "../lib/listRoutes";
import { AdminListSkeleton } from "./AdminListSkeleton";

type AdminRouteErrorProps = {
  /** The page's heading, kept so the owner knows where they are. */
  title: string;
  /** What the page lists, for the friendly message ("photo", "question"). */
  entity: string;
};

/**
 * Error panel for an admin page that could not load, shown inside the admin
 * layout so the menu stays available. Only friendly text is shown, never the
 * raw error. Retry re-runs the route's loaders. The heading takes focus when
 * the panel appears, so keyboard and screen reader users are told at once;
 * when a retry works, focus moves on to the heading of the page that loaded.
 */
export function AdminRouteError({ title, entity }: AdminRouteErrorProps) {
  const error = useRouteError();
  useLogRouteError(error);
  const revalidator = useRevalidator();
  const { pathname } = useLocation();
  const titleId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const retried = useRef(false);
  const { friendly } = toFriendlyError(error, { entity });
  // A list page being retried shows the loading skeleton; the panel returns
  // if it fails again. Forms keep the panel, with Retry disabled.
  const loading = revalidator.state === "loading";
  const showSkeleton = loading && isAdminListPath(pathname);

  useEffect(() => {
    if (loading) retried.current = true;
  }, [loading]);

  // The heading (a new element each time the skeleton goes away) takes focus.
  useEffect(() => {
    if (!showSkeleton) headingRef.current?.focus();
  }, [showSkeleton]);

  // This panel going away after a retry means the page loaded.
  useEffect(
    () => () => {
      if (retried.current) focusPageHeading();
    },
    [],
  );

  if (showSkeleton) return <AdminListSkeleton />;
  return (
    <section aria-labelledby={titleId}>
      <h1
        id={titleId}
        ref={headingRef}
        tabIndex={-1}
        className="font-serif text-3xl font-bold text-forest-900 focus:outline-none"
      >
        {title}
      </h1>
      <p role="alert" className="mt-3 max-w-xl font-semibold text-red-700">
        {friendly}
      </p>
      <Button
        onClick={() => void revalidator.revalidate()}
        disabled={loading}
        variant="outline-dark"
        className="mt-5"
      >
        Retry
      </Button>
    </section>
  );
}
