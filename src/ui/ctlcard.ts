import '../styles/ctlcard.css';
import { t } from '../i18n';

// ── The controls card: the keys (or the touch buttons) for a mode, one row each, key chips then what they do ─────────────
// The Duel and the Race show it where there is time to read it: the Duel while a ship is picked and the round counts in,
// the Race on its menu, in its room and on the lights; both again on their pause cards (owner, 26 December 2026: "the
// controls for both games aren't shown"). Never over the flight itself.

/** A row: the keys (each a chip; a touch row names its button) and what they do. */
export type CtlRow = readonly [keys: readonly string[], what: string];

/** The rows as a card's body: a small head, then key chips and a word. */
export function ctlList(rows: readonly CtlRow[], head = t('Controls'), inline = false): HTMLElement {
  const box = document.createElement('div');
  // inline: the rows run on in a line and wrap, for a card with no room for a column (a phone's race menu)
  box.className = inline ? 'ctl inline' : 'ctl';
  const hd = document.createElement('span');
  hd.className = 'ctl-h';
  hd.textContent = head;
  box.append(hd);
  for (const [keys, what] of rows) {
    const row = document.createElement('span');
    row.className = 'ctl-r';
    const ks = document.createElement('span');
    ks.className = 'ctl-ks';
    for (const k of keys) {
      const kb = document.createElement('kbd');
      kb.className = 'ctl-k';
      kb.textContent = k;
      ks.append(kb);
    }
    const w = document.createElement('span');
    w.className = 'ctl-w';
    w.textContent = what;
    row.append(ks, w);
    box.append(row);
  }
  return box;
}

/** A card that floats in a corner of the screen (bottom right) while there is time to read it. */
export class CtlCard {
  readonly el = document.createElement('div');
  private shownFor = '';

  constructor() {
    this.el.className = 'ctl-card';
    this.el.setAttribute('aria-hidden', 'true');
  }

  /** Up with these rows (redrawn only when they change), or down. */
  show(rows: readonly CtlRow[] | null): void {
    const key = rows ? JSON.stringify(rows) : '';
    if (key !== this.shownFor) {
      this.shownFor = key;
      if (rows) this.el.replaceChildren(ctlList(rows));
    }
    this.el.classList.toggle('on', !!rows);
  }
}

/** The Duel's controls: keys, or the phone's buttons. `special` is the picked ship's special, on Shift or its button. */
export function duelControls(touch: boolean, special: string): CtlRow[] {
  return touch
    ? [
        [[t('Stick')], t('Steer and throttle')],
        [[t('Fire')], t('Guns')],
        [[t('Torpedo')], t('Torpedo or mine')],
        [[special], t('Your special')],
        [[t('Boost')], t('Hold to get away')],
      ]
    : [
        [['W', '↑'], t('Thrust')],
        [['A', 'D'], t('Turn')],
        [['S'], t('Brake and turn')],
        [[t('Space')], t('Fire')],
        [['F'], t('Torpedo or mine')],
        [[t('Shift')], special],
        [['E'], t('Hold to boost')],
        [[t('Esc')], t('Menu')],
      ];
}

/** The Race's controls: keys, a pad, or the phone's buttons. `hold`: "Hold to accelerate" is on. */
export function raceControls(touch: boolean, pad = false, hold = false): CtlRow[] {
  if (pad) {
    return [
      [[t('Stick')], t('Steer')],
      [['B'], t('Brake')],
      [['RB'], t('Hold in a bend, let go to boost')],
      [['LB'], t('Boost · burns the tank')],
      [['X'], t('Use your item · hold B to drop it behind')],
      [['A'], hold ? t('Hold to go') : t('On the last light: a flying start')],
      [['Y'], t('Look behind')],
      [[t('Start')], t('Pause')],
    ];
  }
  return touch
    ? [
        [[t('Stick')], hold ? t('Steer · push to go') : t('Steer')],
        [[t('Drift')], t('Hold in a bend, let go to boost')],
        [[t('Boost')], t('Burns the tank')],
        [[t('Item')], t('Use it · pull back to drop it behind')],
      ]
    : [
        [['A', 'D'], t('Steer')],
        [['S'], t('Brake')],
        [[t('Shift')], t('Hold in a bend, let go to boost')],
        [['E'], t('Boost · burns the tank')],
        [[t('Space')], t('Use your item · hold S to drop it behind')],
        [['W'], hold ? t('Hold to go') : t('On the last light: a flying start')],
        [['Q'], t('Look behind')],
        [[t('Esc')], t('Pause')],
      ];
}
