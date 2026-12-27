// The vectors that can be dragged to the selected point
export const GLOW_COLORS = { r: '#f07800', theta: '#15a34a' };

// The field's own vectors on the Cartesian page
export const FIELD_COLOR = '#323232';

type Pixel = { px: number; py: number };

// Fills an overlay element with an arrow. Its shaft and tip are one shape, so they always line up.
export const buildArrow = (el: HTMLElement, color: string, glows: boolean) => {
  el.style.color = color;
  el.innerHTML = `<svg class="overlay-arrow${glows ? ' overlay-arrow-glow' : ''}"><path class="track"/><path class="arrow"/></svg>`;
};

// Draws the arrow from one pixel to another, relative to where the overlay element is
export const placeArrow = (el: HTMLElement, from: Pixel, to: Pixel, thickness: number, gap: number) => {
  const dx = to.px - from.px;
  const dy = to.py - from.py;
  const length = Math.hypot(dx, dy);
  if (length === 0) {
    // A zero vector is a dot
    el.querySelector('.arrow')?.setAttribute('d', 'M-5 0a5 5 0 1 0 10 0a5 5 0 1 0 -10 0');
    return;
  }
  const headLength = Math.min(11, length);
  const shaftEnd = length - headLength;
  const shaftStart = Math.min(gap, shaftEnd);
  // A pixel position from the distance along the arrow and the distance to its side
  const at = (along: number, side: number) =>
    `${((dx * along - dy * side) / length).toFixed(2)} ${((dy * along + dx * side) / length).toFixed(2)}`;
  const half = thickness / 2;
  el.querySelector('.arrow')?.setAttribute('d', `M${[
    at(shaftStart, -half), at(shaftEnd, -half), at(shaftEnd, -5.5), at(length, 0), at(shaftEnd, 5.5), at(shaftEnd, half), at(shaftStart, half),
  ].join('L')}Z`);
  el.querySelector('.track')?.setAttribute('d', `M${at(shaftStart, 0)}L${at(length, 0)}`);
};
