// ── Arrivals: how a pop-up shows that it came over the air (docs/DESIGN-GUIDELINES.md, "Motion") ─────────
// A fresh message marks its pop-up `data-rx` for a moment: the signal bars fill in one by one, one reflection crosses
// the glass's edge band. A message that replaces one already on screen marks it
// `data-ring` instead: one ring from the antenna, the bars stay full. Both marks go once the effects have run, so a
// redraw (a document opened and closed) never plays them again. Everything here is CSS; with reduced motion nothing
// moves and the bars are simply full.

const CLEAR_MS = 2400;
const timers = new WeakMap<HTMLElement, number>();

/** Mark a pop-up as just arrived (`again`: it replaced a message that was already open). */
export function arrive(el: HTMLElement, again = false): void {
  clearTimeout(timers.get(el));
  delete el.dataset.rx;
  delete el.dataset.ring;
  void el.offsetWidth; // restart the CSS animations
  el.dataset[again ? 'ring' : 'rx'] = '';
  timers.set(el, window.setTimeout(() => settle(el), CLEAR_MS));
}

/** Drop the marks at once (a redraw that is not a new message). */
export function settle(el: HTMLElement): void {
  clearTimeout(timers.get(el));
  delete el.dataset.rx;
  delete el.dataset.ring;
}

/** The header's signal bars: four, filled; they fill in one by one while the pop-up is arriving. */
export function bars(): HTMLElement {
  const b = document.createElement('i');
  b.className = 'rx-bars';
  b.setAttribute('aria-hidden', 'true');
  b.append(...[0, 1, 2, 3].map(() => document.createElement('i')));
  return b;
}

// a hidden page stops every ambient effect where it is
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => document.documentElement.classList.toggle('page-hidden', document.hidden));
}
