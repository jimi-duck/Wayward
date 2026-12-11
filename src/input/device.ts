// ── what kind of device this is ───────────────────────────────────────────
// Decided once, at load. A touch screen first is a phone or a tablet: the
// touch controls, the touch quality governor and lean rock meshes. An iPad
// counts even with a keyboard or trackpad on it: iPadOS says it is a Mac, and
// with a trackpad the browser reports a fine pointer, which once started an
// iPad on a computer's High tier at full size (docs/PERF.md pass 32).

/** An iPad, whatever it says: a "Mac" with a touch screen (no Mac has one). */
export function isIpad(nav: Pick<Navigator, 'maxTouchPoints' | 'userAgent'> = navigator): boolean {
  return /iPad/.test(nav.userAgent) || (nav.maxTouchPoints > 1 && /Macintosh/.test(nav.userAgent));
}

/** A phone or a tablet: played by touch first. */
export function touchFirst(): boolean {
  return matchMedia('(pointer: coarse)').matches || isIpad();
}

/** A touch screen at least this many CSS pixels on its short side is a tablet (every iPad; no phone). */
const TABLET_SHORT = 600;

/** A tablet: touch first, on a big screen. It draws to a pixel budget (render/quality.ts) and steers more gently. */
export function isTablet(): boolean {
  return touchFirst() && Math.min(screen.width, screen.height) >= TABLET_SHORT;
}
