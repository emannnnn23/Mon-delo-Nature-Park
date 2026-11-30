import { useEffect, useState } from "react";

type HeaderScroll = {
  /** False in the pre-rendered markup and the hydration render, true after. */
  ready: boolean;
  /** True once the page has scrolled more than the threshold. */
  scrolled: boolean;
  /** True a couple of frames after `ready`: colour changes may then fade. */
  animate: boolean;
};

/**
 * Scroll state for the site header. Starts as not ready and not scrolled, so
 * the pre-rendered markup and the first client render agree. `ready` and
 * `scrolled` are set by one state update in one effect, so the first render
 * after hydration already has the right `scrolled` value for wherever the
 * page was scrolled to (a visitor may scroll before the scripts load); two
 * separate updates could commit a frame in between that is ready but not yet
 * solid. `animate` follows two animation frames later, so that first change of
 * colour is not a fade.
 */
export function useHeaderScroll(threshold: number): HeaderScroll {
  const [state, setState] = useState({ ready: false, scrolled: false });
  const [animate, setAnimate] = useState(false);

  useEffect(() => {
    const update = () => {
      const scrolled = window.scrollY > threshold;
      setState((prev) =>
        prev.ready && prev.scrolled === scrolled
          ? prev
          : { ready: true, scrolled },
      );
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    // Two frames on, the first colour change has been painted: from then on
    // changes may fade.
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setAnimate(true));
    });
    return () => {
      window.removeEventListener("scroll", update);
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [threshold]);

  return { ...state, animate };
}
