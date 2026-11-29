import { t } from '../i18n';
import { TIPS } from '../content/tips';

// ── The start-up screen: the canopy's optical calibration (owner, 28 and 29 November 2026) ──────────────────
// While main.ts warms the shaders and the governor finds the quality, the screen reads as the cockpit visor powering on
// over the title's art, to the owner's mockup of 29 November: a visor frame with the name and a Loading pill, the reticle
// whose arc fills amber to cyan as the horizon levels, the wordmark, one status line walking through the visor's checks,
// the gauge, a scanning pill with what the ship is doing, and one tip on the frame's foot (content/tips.ts). Motion glides
// (owner: "less jerky, more smooth"): the progress is eased here every frame, so a jump in what main.ts reports never shows.
// Everything moves by transform, opacity or a stroke's dash, so the screen costs the frames it measures next to nothing;
// with reduced motion nothing turns or pulses, the brackets start in place and the progress still fills.

/** How quickly the shown progress closes on the reported one (per second): about a third of a second to settle. */
const EASE = 7;
/** The finish: the gauge glides to full over this long, holds lit, then the screen clears (ms). */
const FILL_MS = 420;
const HOLD_MS = 360;
const OUT_MS = 560;
/** A status line fades out, changes and fades back in over this long (ms). */
const SWAP_MS = 160;

function el<T extends Element = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`#${id} is missing from index.html`);
  return node as unknown as T;
}

const easeOut = (x: number) => 1 - (1 - x) ** 3;

/** The status line and the scan pill's line for a share of the calibration done. */
function status(p: number): [string, string] {
  return p >= 1 ? ['Canopy ready // All sensors nominal', 'Clear to fly']
    : p >= 0.85 ? ['Gyro stabilisers armed', 'Charging the drive…']
      : p >= 0.6 ? ['Vector core // Kinematic trajectory synch', 'Syncing nav beacons…']
        : p >= 0.25 ? ['Aligning // Focal aperture lock', 'Scanning jump vector…']
          : ['Zeroing visor reticle matrix…', 'Waking flight systems…'];
}

export class CalibScreen {
  private readonly root = el('calib');
  /** The arc and its glow. */
  private readonly arcs = [...el('cb-r').querySelectorAll<SVGPathElement>('.cb-arc')];
  private readonly sub = el('cb-sub');
  private readonly loading = el('cb-ld');
  private readonly bar = el('cb-bar');
  private readonly pct = el('cb-p');
  private readonly line = el('cb-s');
  /** The reported progress and the shown one, 0 to 1. */
  private target = 0;
  private shown = 0;
  private lastPct = -1;
  private lastLine = '';
  private lastSub = '';
  private swapTimer = 0;
  private frame = 0;
  private lastT = 0;
  private finishing = false;
  private finishFrom = 0;
  private finishAt = 0;
  /** Which showing this is, so a timer left from the last one never touches a new one. */
  private run = 0;
  private lastTip = -1;

  get open(): boolean {
    return this.root.classList.contains('on');
  }

  /** Up, at nought: the brackets inset, the horizon tilted, and a tip for this mode and screen. */
  show(mode: 'arcade' | 'breakout', touch: boolean): void {
    this.run++;
    this.target = 0;
    this.shown = 0;
    this.lastPct = -1;
    this.lastLine = '';
    this.finishing = false;
    clearTimeout(this.swapTimer);
    this.line.classList.remove('sw');
    this.sub.classList.remove('sw');
    this.loading.textContent = t('Loading…');
    this.root.classList.remove('locked', 'ready', 'out');
    this.tip(mode, touch);
    this.paint();
    this.root.classList.add('on');
    cancelAnimationFrame(this.frame);
    this.lastT = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  /** The calibration's progress, 0 to 1. The screen eases towards it and never fills before `ready`. */
  set(p: number): void {
    if (!this.finishing) this.target = Math.max(this.target, Math.min(0.97, p));
  }

  /** All checks done: the gauge glides to full and lights teal, then the screen clears. `clear` runs as it clears. */
  ready(clear: () => void): void {
    if (this.finishing) return;
    this.finishing = true;
    this.finishFrom = this.shown;
    this.finishAt = performance.now();
    const run = this.run;
    window.setTimeout(() => {
      if (run !== this.run) return;
      this.root.classList.add('ready');
      this.loading.textContent = t('Ready');
      window.setTimeout(() => {
        if (run !== this.run) return;
        this.root.classList.add('out');
        clear();
        window.setTimeout(() => {
          if (run !== this.run) return;
          cancelAnimationFrame(this.frame);
          this.root.classList.remove('on', 'out', 'ready', 'locked');
        }, OUT_MS);
      }, HOLD_MS);
    }, FILL_MS);
  }

  private readonly tick = (now: number): void => {
    const dt = Math.min(0.1, Math.max(0, (now - this.lastT) / 1000));
    this.lastT = now;
    if (this.finishing) {
      const k = Math.min(1, (now - this.finishAt) / FILL_MS);
      this.shown = this.finishFrom + (1 - this.finishFrom) * easeOut(k);
    } else {
      this.shown += (this.target - this.shown) * (1 - Math.exp(-EASE * dt));
    }
    this.paint();
    if (this.open) this.frame = requestAnimationFrame(this.tick);
  };

  /** One tip that holds for this mode and screen, not the one shown last time. */
  private tip(mode: 'arcade' | 'breakout', touch: boolean): void {
    const fits = TIPS.map((tip, i) => ({ tip, i })).filter(({ tip, i }) => (!tip.mode || tip.mode === mode) && !(touch && tip.touch === null) && i !== this.lastTip);
    const pick = fits[Math.floor(Math.random() * fits.length)];
    const key = el('cb-key'), line = el('cb-tip');
    if (!pick) { key.hidden = true; line.textContent = ''; return; }
    this.lastTip = pick.i;
    const { tip } = pick;
    key.hidden = !tip.key || touch;
    key.textContent = tip.key ?? '';
    line.textContent = t(touch && tip.touch ? tip.touch : tip.text);
  }

  private paint(): void {
    const p = this.shown;
    // the gauge, the arc and the counter follow the eased progress every frame
    this.bar.style.setProperty('--p', p.toFixed(4));
    const dash = `${(p * 100).toFixed(2)} 100`;
    for (const arc of this.arcs) arc.style.strokeDasharray = dash;
    const pct = Math.min(100, Math.round(p * 100));
    if (pct !== this.lastPct) {
      this.lastPct = pct;
      this.pct.textContent = `${pct}%`;
    }
    // the brackets settle onto the edges and the horizon levels once the aperture locks
    this.root.classList.toggle('locked', p >= 0.25);
    // a new status line fades in where the last faded out
    // the ready line comes as the gauge starts its last glide, so it is read, not glimpsed
    const [main, scan] = status(this.finishing ? 1 : p);
    const next = t(main);
    if (next !== this.lastLine) {
      const first = this.lastLine === '';
      this.lastLine = next;
      this.lastSub = t(scan);
      clearTimeout(this.swapTimer);
      if (first) { this.line.textContent = next; this.sub.textContent = this.lastSub; return; }
      this.line.classList.add('sw');
      this.sub.classList.add('sw');
      this.swapTimer = window.setTimeout(() => {
        this.line.textContent = this.lastLine;
        this.sub.textContent = this.lastSub;
        this.line.classList.remove('sw');
        this.sub.classList.remove('sw');
      }, SWAP_MS);
    }
  }
}
