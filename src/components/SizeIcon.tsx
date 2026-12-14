import type { ModelSize } from '../shared/types.js';

/* An upright pill per size (viewBox 32×24): all the same height, only the width grows. Abstract on
 * purpose, so there is no body or garment to measure anyone against, but upright like a figure so
 * it still hints at what it controls. The widest stays inside the button so the selected color
 * shows around it. */
const WIDTH: Record<ModelSize, number> = {
  thin: 4,
  midsize: 7.5,
  plus: 11,
  extended: 14.5,
};

/** A small pill icon for the model-size picker; decorative, so the button carries the name. */
export function SizeIcon({ size }: { size: ModelSize }) {
  const w = WIDTH[size];
  return (
    <svg className="size-icon" viewBox="0 0 32 24" aria-hidden="true" focusable="false">
      <rect x={16 - w / 2} y="4" width={w} height="16" rx={w / 2} />
    </svg>
  );
}
