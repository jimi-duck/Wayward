import { h } from './dom';

// ── a coach mark ──────────────────────────────────────────────────────────
// A tooltip that points at one control and says what to do with it and why: the guided first dock's teacher
// (sim/firstdock.ts). One at a time, never in the way: it takes no taps, so the control under it and everything
// round it work as before, and it follows its control when the window changes size. The control gets a ring.

let tip: HTMLElement | null = null;
let ringed: HTMLElement | null = null;
let raf = 0;
let place: (() => void) | null = null;

/** Point at `target` with a headline and one line; replaces any mark already up. `side` is a preference: it flips when there is no room. */
export function coach(target: HTMLElement, head: string, line: string, side: 'above' | 'below' = 'above'): void {
  uncoach();
  ringed = target;
  target.classList.add('coached');
  tip = h('div', 'coach', '', h('b', '', head), h('span', '', line));
  tip.setAttribute('role', 'status');
  document.body.append(tip);
  place = () => {
    if (!tip || !target.isConnected) return;
    const r = target.getBoundingClientRect();
    // a control not laid out yet (its screen still opening, or under another) has no box: no mark until it has one
    tip.hidden = !r.width && !r.height;
    if (tip.hidden) return;
    const t = tip.getBoundingClientRect(), vw = innerWidth, vh = innerHeight, gap = 12, m = 8;
    const roomAbove = r.top - gap - m >= t.height, roomBelow = vh - r.bottom - gap - m >= t.height;
    const up = side === 'above' ? roomAbove || !roomBelow : !(roomBelow || !roomAbove);
    const x = Math.max(m, Math.min(vw - t.width - m, r.left + r.width / 2 - t.width / 2));
    const y = up ? r.top - gap - t.height : r.bottom + gap;
    tip.style.left = `${Math.round(x)}px`;
    tip.style.top = `${Math.round(Math.max(m, Math.min(vh - t.height - m, y)))}px`;
    // the arrow points at the middle of the control, wherever the box had to go
    tip.style.setProperty('--ax', `${Math.round(Math.max(14, Math.min(t.width - 14, r.left + r.width / 2 - x)))}px`);
    tip.classList.toggle('up', up);
    tip.classList.toggle('down', !up);
  };
  // placed every frame while it is up: the screen under it can open, scroll or settle at any time (a mark placed while
  // the dock was still hidden sat in the top left corner, 14 December 2026)
  const loop = () => { place?.(); raf = requestAnimationFrame(loop); };
  loop();
  addEventListener('resize', onResize);
}

function onResize(): void {
  place?.();
}

/** Take the mark down. */
export function uncoach(): void {
  cancelAnimationFrame(raf);
  removeEventListener('resize', onResize);
  tip?.remove();
  tip = null;
  ringed?.classList.remove('coached');
  ringed = null;
  place = null;
}
