import type { KeyboardEvent } from 'react';

/** Keyboard behavior for a row of role="radio" buttons, as screen readers announce it: only the
 * checked radio is a Tab stop (tabIndex 0, the others -1), and the arrow keys move to the
 * previous/next radio and select it, wrapping at the ends. Spread `radio(i)` on each button. */
export function rovingRadio<T>(values: readonly T[], selected: T, onSelect: (value: T) => void) {
  const index = Math.max(0, values.indexOf(selected));
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (index + step + values.length) % values.length;
    onSelect(values[next]);
    // Focus follows the selection: the group's radio at `next`
    e.currentTarget.parentElement?.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus();
  };
  return (i: number) => ({ tabIndex: i === index ? 0 : -1, onKeyDown });
}
