import { t } from '../i18n';
import { TIPS, type TipDef } from '../content/tips';
import type { Device } from '../input/types';
import { replay } from './replay';

// ── The start-up screen: the canopy's optical calibration (owner, 28 and 29 November 2026) ──────────────────
// While main.ts warms the shaders and the governor finds the quality, the screen reads as the ship's navigation preparing a
// jump, over the title's art (owner's mockups and polish brief of 29 November): a visor frame with the name and a Loading
// light, the aperture (a progress arc with a travelling highlight and a lit leading edge, a cyan segment turning the other
// way, ticks that pulse on their own, a slow scanning sweep, a breathing flight-path marker), the wordmark, the stage, the
// gauge, what the ship is doing, and a tip card from the onboard computer that turns every few seconds (content/tips.ts),
// with the key, button or touch for the player's own controls.
//
// The gauge is honest: main.ts reports only what has really happened (shaders linked, warm rounds drawn, the verdict window
// run), and the stage names follow those steps. Before the shaders report there is nothing to count, so the gauge shows an
// idle shimmer instead of a number climbing on a timer. The shown progress eases towards the reported one every frame
// (never past it, never back), and at the end glides to full, holds, and the screen clears.
//
// Everything moves by transform, opacity or a stroke's dash; the turning parts are their own layers, so the screen costs the
// frames it measures next to nothing. Its animations run only while it is up, and its frame loop stops when it clears. With
// reduced motion nothing turns, drifts or pulses: the progress still fills and the tips still change.

/** How quickly the shown progress closes on the reported one (per second): about a fifth of a second to settle. */
const EASE = 10;
/** The finish: the gauge glides to full over this long, holds lit, then the screen clears (ms). */
const FILL_MS = 380;
const HOLD_MS = 360;
const OUT_MS = 560;
/** A status line fades out, changes and fades back in over this long (ms). */
const SWAP_MS = 180;
/** A tip stays this long before the next one fades in (ms). */
const TIP_MS = 5200;
/** The arc's highlight runs round the filled part in this long (ms). */
const SHINE_MS = 2600;

function el<T extends Element = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`#${id} is missing from index.html`);
  return node as unknown as T;
}

const easeOut = (x: number) => 1 - (1 - x) ** 3;

/** The stage, and what the ship is doing in it, for a share of the start-up done (the shares main.ts gives each step). */
function stage(p: number): [string, string] {
  return p >= 1 ? ['Jump system ready', 'Clear to fly']
    : p >= 0.8 ? ['Aligning focal aperture', 'Locking canopy optics…']
      : p >= 0.6 ? ['Synchronising sector', 'Matching local traffic…']
        : p >= 0.4 ? ['Scanning jump vector', 'Reading the drive line…']
          : p >= 0.2 ? ['Calibrating navigation', 'Charting the sector…']
            : ['Initialising ship systems', 'Reactor coming online…'];
}

export class CalibScreen {
  private readonly root = el('calib');
  private readonly arcs = [...el('cb-r').querySelectorAll<SVGPathElement>('.cb-arc')];
  private readonly shine = el<SVGPathElement>('cb-shine');
  private readonly edge = el<SVGCircleElement>('cb-edge');
  private readonly sub = el('cb-sub');
  private readonly loading = el('cb-ld');
  private readonly bar = el('cb-bar');
  private readonly pct = el('cb-p');
  private readonly line = el('cb-s');
  private readonly tipCard = el('cb-tipc');
  private readonly reduce = matchMedia('(prefers-reduced-motion: reduce)');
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
  private tipTimer = 0;
  private tipSwap = 0;
  private fits: TipDef[] = [];
  private device: Device = 'keyboard';

  get open(): boolean {
    return this.root.classList.contains('on');
  }

  /** Up, at nought: the frame inset, the horizon tilted, and a tip for this mode and the player's controls. */
  show(mode: 'arcade' | 'breakout', device: Device): void {
    this.run++;
    this.target = 0;
    this.shown = 0;
    this.lastPct = -1;
    this.lastLine = '';
    this.finishing = false;
    this.device = device;
    clearTimeout(this.swapTimer);
    this.line.classList.remove('sw');
    this.sub.classList.remove('sw');
    this.loading.textContent = t('Loading…');
    this.root.classList.remove('locked', 'ready', 'out', 'idle');
    this.fits = TIPS.filter((tip) => (!tip.mode || tip.mode === mode) && !(device === 'touch' && tip.touch === null) && !(device === 'gamepad' && tip.pad === null));
    this.tip();
    this.paint(performance.now());
    this.root.classList.add('on');
    cancelAnimationFrame(this.frame);
    this.lastT = performance.now();
    this.frame = requestAnimationFrame(this.tick);
    clearInterval(this.tipTimer);
    const run = this.run;
    this.tipTimer = window.setInterval(() => { if (run === this.run && !this.finishing) this.turnTip(); }, TIP_MS);
  }

  /** The progress, 0 to 1, and whether there is nothing to count yet. It never fills before `ready`, and never goes back. */
  set(p: number, idle = false): void {
    if (this.finishing) return;
    this.target = Math.max(this.target, Math.min(0.99, p));
    this.root.classList.toggle('idle', idle);
  }

  /** All checks done: the gauge glides to full and lights cyan, then the screen clears. `clear` runs as it clears. */
  ready(clear: () => void): void {
    if (this.finishing) return;
    this.finishing = true;
    this.finishFrom = this.shown;
    this.finishAt = performance.now();
    this.root.classList.remove('idle');
    clearInterval(this.tipTimer);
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
          clearTimeout(this.tipSwap);
          this.root.classList.remove('on', 'out', 'ready', 'locked', 'idle');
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
    this.paint(now);
    if (this.open) this.frame = requestAnimationFrame(this.tick);
  };

  /** The next fitting tip, not the one shown last, faded across. */
  private turnTip(): void {
    if (this.fits.length < 2) return;
    this.tipCard.classList.add('sw');
    clearTimeout(this.tipSwap);
    this.tipSwap = window.setTimeout(() => {
      this.tip();
      this.tipCard.classList.remove('sw');
    }, 420);
  }

  /** One fitting tip, with the key, button or touch for the controls in hand. */
  private tip(): void {
    const choice = this.fits.filter((tip) => TIPS.indexOf(tip) !== this.lastTip);
    const tip = choice[Math.floor(Math.random() * choice.length)];
    const cap = el('cb-key'), cat = el('cb-cat'), line = el('cb-tip');
    this.tipCard.hidden = !tip;
    if (!tip) return;
    this.lastTip = TIPS.indexOf(tip);
    const label = this.device === 'gamepad' ? tip.pad : this.device === 'touch' ? undefined : tip.key;
    // a key cap on a keyboard, a round button on a controller, a tap mark on a touch screen; the computer's mark for a rule
    cap.dataset.kind = this.device === 'touch' && tip.touch !== undefined ? 'touch' : label ? this.device : 'info';
    cap.textContent = label ?? '';
    cat.textContent = t(tip.cat);
    line.textContent = t(this.device === 'touch' && tip.touch ? tip.touch : tip.text);
  }

  private paint(now: number): void {
    const p = this.shown;
    // the gauge, the arc and the counter follow the eased progress every frame
    this.bar.style.setProperty('--p', p.toFixed(4));
    const dash = `${(p * 100).toFixed(2)} 100`;
    // at nought a round cap would still draw a dot: the arc shows once there is something to show
    const shows = p > 0.004 ? '' : '0';
    for (const arc of this.arcs) { arc.style.strokeDasharray = dash; arc.style.opacity = shows; }
    // the arc's lit leading edge, and a highlight that runs round the filled part and fades out before the edge
    const a = p * Math.PI * 2;
    this.edge.setAttribute('cx', (Math.sin(a) * 91).toFixed(2));
    this.edge.setAttribute('cy', (-Math.cos(a) * 91).toFixed(2));
    this.edge.style.opacity = p > 0.01 && p < 1 ? '1' : '0';
    if (!this.reduce.matches && p > 0.08) {
      const run = ((now % SHINE_MS) / SHINE_MS) * p * 100;
      this.shine.style.strokeDashoffset = (-run).toFixed(2);
      this.shine.style.opacity = Math.max(0, Math.min(1, (p * 100 - run - 6) / 8, run / 6)).toFixed(3);
    } else this.shine.style.opacity = '0';
    const pct = Math.min(100, Math.round(p * 100));
    if (pct !== this.lastPct) {
      this.lastPct = pct;
      this.pct.textContent = `${pct}%`;
    }
    // the frame settles onto the edges and the horizon levels once the navigation is calibrating
    this.root.classList.toggle('locked', p >= 0.2);
    // a new stage fades in where the last faded out; the ready line comes as the gauge starts its last glide
    const [main, scan] = stage(this.finishing ? 1 : p);
    const next = t(main);
    if (next !== this.lastLine) {
      const first = this.lastLine === '';
      this.lastLine = next;
      this.lastSub = t(scan);
      clearTimeout(this.swapTimer);
      if (first) { this.line.textContent = next; this.sub.textContent = this.lastSub; return; }
      this.line.classList.add('sw');
      this.sub.classList.add('sw');
      // the flight-path marker answers each new stage with a small surge
      replay(this.root, 'kick');
      this.swapTimer = window.setTimeout(() => {
        this.line.textContent = this.lastLine;
        this.sub.textContent = this.lastSub;
        this.line.classList.remove('sw');
        this.sub.classList.remove('sw');
      }, SWAP_MS);
    }
  }
}
