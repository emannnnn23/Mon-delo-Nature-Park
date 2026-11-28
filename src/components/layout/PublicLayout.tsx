import { useRef, type ReactNode } from "react";
import { useFocusOnNavigation } from "../../hooks/useFocusOnNavigation";
import type { Announcement, SiteSettings } from "../../types/content";
import { AnnouncementStrip } from "./AnnouncementStrip";
import { NavigationProgress } from "./NavigationProgress";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";

type PublicLayoutProps = {
  settings: SiteSettings;
  announcement: Announcement | null;
  /** True when the page opens with a hero the header should float over. */
  overHero: boolean;
  /** Copyright year shown in the footer. */
  year: number;
  children: ReactNode;
};

/**
 * Frame for every public page. The announcement strip sits above the sticky
 * header so a hero page can still slide up behind a transparent header. The
 * skip link's focus ring is two-tone (dark inside, light outside) so it shows
 * on the forest header and on the ivory page alike.
 */
export function PublicLayout({
  settings,
  announcement,
  overHero,
  year,
  children,
}: PublicLayoutProps) {
  const mainRef = useRef<HTMLElement>(null);
  useFocusOnNavigation(mainRef);
  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-full focus:bg-gold-500 focus:px-5 focus:py-3 focus:text-sm focus:font-semibold focus:text-ink-900 focus-visible:shadow-[0_0_0_2px_var(--color-ink-900),0_0_0_5px_var(--color-ivory-50)] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-transparent"
      >
        Skip to content
      </a>
      <NavigationProgress />
      <AnnouncementStrip announcement={announcement} />
      <SiteHeader overHero={overHero} parkName={settings.parkName} />
      <main
        ref={mainRef}
        id="main"
        tabIndex={-1}
        className="flex-1 focus:outline-none"
      >
        {children}
      </main>
      <SiteFooter settings={settings} year={year} />
    </div>
  );
}
