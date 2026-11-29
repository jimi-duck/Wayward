import { t } from '../i18n';
import { TIPS, type TipDef } from '../content/tips';
import type { Device } from '../input/types';

// ── a tip card from the onboard computer (content/tips.ts) ───────────────────
// Shared by the start-up screen (ui/calib.ts) and the pause menu: the category, the line, and a mark for the player's own
// controls (a key cap on a keyboard, a round button on a controller, a tap on a touch screen, the computer's own mark for
// a rule with nothing to press).

/** The tips that hold for this mode and these controls. */
export function tipsFor(mode: 'arcade' | 'breakout', device: Device): TipDef[] {
  return TIPS.filter((tip) => (!tip.mode || tip.mode === mode) && !(device === 'touch' && tip.touch === null) && !(device === 'gamepad' && tip.pad === null));
}

/** One of `fits` at random, not `last` when there is another. */
export function pickTip(fits: readonly TipDef[], last: TipDef | null): TipDef | null {
  const choice = fits.length > 1 ? fits.filter((tip) => tip !== last) : fits;
  return choice[Math.floor(Math.random() * choice.length)] ?? null;
}

/** Fill a card's mark, category and line for `tip` on `device`. */
export function paintTip(tip: TipDef, device: Device, cap: HTMLElement, cat: HTMLElement, line: HTMLElement): void {
  const label = device === 'gamepad' ? tip.pad : device === 'touch' ? undefined : tip.key;
  cap.dataset.kind = device === 'touch' && tip.touch !== undefined ? 'touch' : label ? device : 'info';
  cap.textContent = label ?? '';
  cat.textContent = t(tip.cat);
  line.textContent = t(device === 'touch' && tip.touch ? tip.touch : tip.text);
}
