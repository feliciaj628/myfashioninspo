import { useEffect, type RefObject } from 'react';

/** Keeps a CSS variable on <html> (e.g. `--nav-h`) equal to an element's current height, so
 * stylesheets can size things to what's left of the screen. Removed when the element goes. */
export function useCssHeightVar(ref: RefObject<HTMLElement | null>, name: `--${string}`) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement.style;
    const observer = new ResizeObserver(() => root.setProperty(name, `${el.getBoundingClientRect().height}px`));
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.removeProperty(name);
    };
  }, [ref, name]);
}
