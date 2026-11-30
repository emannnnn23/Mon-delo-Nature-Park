import { ArrowRight, Menu } from "lucide-react";
import { useRef, useState } from "react";
import { Link, NavLink } from "react-router";
import { useHeaderScroll } from "../../hooks/useHeaderScroll";
import { displayParkName } from "../../lib/siteName";
import { Button } from "../common/Button";
import { Logo } from "../common/Logo";
import { MobileMenu } from "./MobileMenu";
import { NAV_LINKS } from "./navLinks";

export { NAV_LINKS };

type SiteHeaderProps = {
  /** True on pages that open with a full-bleed hero the header floats over. */
  overHero: boolean;
  /** The park's name from Settings, for the logo and the home link. */
  parkName: string;
};

/**
 * Top bar, 5rem tall. Everywhere but over a hero it is sticky and solid forest
 * from the first paint. Over a hero it is transparent, pulled up by its own
 * height so the hero sits behind it, and sticky only once the page is
 * ready: until then (the pre-rendered markup and the hydration render, which
 * must match) it is positioned in the flow and scrolls away with the hero. A
 * sticky transparent bar would float over the ivory page below the hero with
 * ivory text, and nothing could turn it solid before scripts run. It becomes
 * sticky in the same render that knows whether the page is already scrolled
 * (see `useHeaderScroll`), and without a fade the first time. After that it
 * is transparent at the top and turns solid when the page scrolls.
 */
export function SiteHeader({
  overHero,
  parkName: parkNameSetting,
}: SiteHeaderProps) {
  const parkName = displayParkName(parkNameSetting);
  const { ready, scrolled, animate } = useHeaderScroll(24);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const solid = !overHero || scrolled;
  // Same footprint either way (in flow, 5rem tall, pulled up by the same
  // amount), so becoming sticky moves nothing.
  const position = !overHero || ready ? "sticky top-0" : "relative";

  return (
    <header
      data-surface="dark"
      className={`${position} z-40 h-20 text-ivory-50 ${animate ? "transition-colors duration-300" : ""} ${
        overHero ? "-mb-20" : ""
      } ${solid ? "bg-forest-900 shadow-[0_1px_0_0_rgb(248_245_236/0.08)]" : "bg-transparent"}`}
    >
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-6 px-5 sm:px-8 lg:grid lg:grid-cols-[1fr_auto_1fr]">
        <Link
          to="/"
          aria-label={`${parkName}, home`}
          className="inline-flex min-h-11 items-center justify-self-start rounded-sm"
        >
          <Logo tone="light" name={parkName} />
        </Link>

        <nav aria-label="Main" className="hidden lg:block">
          <ul role="list" className="flex items-center gap-8">
            {NAV_LINKS.map(({ to, label }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={to === "/"}
                  className={({ isActive }) =>
                    `relative inline-flex min-h-11 items-center px-1 font-serif text-base transition-colors after:absolute after:inset-x-0 after:bottom-1 after:h-0.5 after:bg-gold-500 after:transition-opacity ${
                      isActive
                        ? "text-gold-500 after:opacity-100"
                        : "text-ivory-50 after:opacity-0 hover:text-gold-500"
                    }`
                  }
                >
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center justify-self-end">
          {/* Wrapped: a `hidden` class on Button loses to its base `inline-flex`. */}
          <div className="hidden lg:block">
            <Button to="/visit" variant="gold" icon={ArrowRight}>
              Plan Your Visit
            </Button>
          </div>
          <button
            ref={menuButtonRef}
            type="button"
            aria-label="Open menu"
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
            className="-mr-2 inline-flex size-11 items-center justify-center rounded-full hover:bg-ivory-50/10 lg:hidden"
          >
            <Menu aria-hidden="true" className="size-6" />
          </button>
        </div>
      </div>

      {menuOpen ? (
        <MobileMenu
          parkName={parkName}
          onClose={() => setMenuOpen(false)}
          returnFocusRef={menuButtonRef}
        />
      ) : null}
    </header>
  );
}
