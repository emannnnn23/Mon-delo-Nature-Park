import { displayParkName } from "~/lib/siteName";
import type { Tone } from "./Eyebrow";

type LogoProps = {
  /** "light" = ivory text for dark backgrounds, "dark" = forest text for light ones. */
  tone?: Tone;
  className?: string;
  /** The park's name from Settings; the built-in name when none is loaded or it is blank. */
  name?: string;
};

/**
 * Splits a park name over the two wordmark lines: the first word on the large
 * line, the rest on the small one ("Mondelos" / "Nature Park"). A one-word
 * name has no second line.
 */
function wordmarkLines(name: string): [string, string] {
  const [first = "", ...rest] = name.trim().split(/\s+/);
  return [first, rest.join(" ")];
}

/** Park mark (sun over a gold ridge and green hills) with the park's name as wordmark. */
export function Logo({ tone = "dark", className = "", name }: LogoProps) {
  const parkName = displayParkName(name);
  const [top, bottom] = wordmarkLines(parkName);
  const isLight = tone === "light";
  const hillBack = isLight ? "fill-hill-mid" : "fill-forest-800";
  const hillFront = isLight ? "fill-hill-light" : "fill-forest-900";

  return (
    <span
      role="img"
      aria-label={parkName}
      className={`inline-flex items-center gap-3 ${className}`.trim()}
    >
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 64 44"
        className="h-10 w-auto shrink-0"
      >
        <circle cx="45" cy="10" r="5.5" className="fill-gold-500" />
        <path
          d="M3 32 L21 8 L30 21 L36 14 L57 32 Z"
          className="fill-gold-500"
        />
        <path
          d="M0 33 C11 27 21 27 30 31 C39 35 50 34 64 26 V36 C64 40 62 42 58 42 H6 C2 42 0 40 0 36 Z"
          className={hillBack}
        />
        <path
          d="M0 39 C13 33 25 35 34 38 C43 41 53 40 64 34 V38 C64 41 62 42 58 42 H6 C2 42 0 41 0 38 Z"
          className={hillFront}
        />
      </svg>
      <span aria-hidden="true" className="flex flex-col leading-none">
        <span
          className={`font-serif text-xl font-semibold tracking-[0.16em] ${
            isLight ? "text-ivory-50" : "text-forest-900"
          }`}
        >
          {top.toUpperCase()}
        </span>
        {/* A real space between the two lines, so the text a sighted person
            reads here is the whole name, which the link's label starts with. */}
        {bottom ? " " : null}
        {bottom ? (
          <span
            className={`mt-1.5 font-sans text-[0.6875rem] font-medium tracking-[0.34em] ${
              isLight ? "text-ivory-50/80" : "text-earth-700"
            }`}
          >
            {bottom.toUpperCase()}
          </span>
        ) : null}
      </span>
    </span>
  );
}
