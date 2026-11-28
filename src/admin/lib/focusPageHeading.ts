/**
 * Moves keyboard focus to the page's main heading (or to the main area when
 * there is no heading). For after a loading skeleton replaced the page the
 * owner was on: without it focus falls back to the start of the document.
 */
export function focusPageHeading(): void {
  const main = document.getElementById("main");
  const heading = (main ?? document).querySelector<HTMLElement>("h1");
  const target = heading ?? main;
  if (!target) return;
  // A heading is not focusable by default; this lets it take focus from code
  // without adding it to the Tab order.
  if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
  target.focus();
}
