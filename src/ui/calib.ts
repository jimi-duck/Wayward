import { t } from '../i18n';
import { TIPS } from '../content/tips';

// ── The start-up screen: the canopy's optical calibration (owner, 28 and 29 November 2026) ──────────────────
// While main.ts warms the shaders and the governor finds the quality, the screen reads as the cockpit visor powering on
// over the title's art: four brackets lock to the screen's edges, the horizon levels in a flight reticle (heading tape,
// pitch ladder, flight-path marker) as an amber arc and a thin gauge step up, and one status line walks through the
// visor's checks. One tip sits under the gauge (content/tips.ts). Few words, lines a little heavier than hairlines (the
// owner's mockup, 29 November). Everything moves by transform and opacity, so the screen costs the frames it measures
// next to nothing; with reduced motion nothing turns or pulses and the brackets are simply locked.

const STEPS = 20;
/** A mechanical leap: the gauge moves at most this often, a step or two at a time. */
const LEAP_MS = 110;
/** How long the ready flash holds before the screen clears (the world waits for it). */
const READY_MS = 520;
/** The clearing: an iris out over this long (hud.css). */
const OUT_MS = 460;

function el<T extends Element = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`#${id} is missing from index.html`);
  return node as unknown as T;
}

/** The reticle's repeated geometry, drawn once: the tick ring, the heading tape and the pitch ladder. */
function drawReticle(svg: SVGSVGElement): void {
  const parts: string[] = [];
  // the tick ring: 72 ticks, every sixth long
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2, long = i % 6 === 0;
    const r0 = long ? 108 : 113, r1 = 120;
    const c = Math.cos(a), s = Math.sin(a);
    parts.push(`<line class="cb-tick${long ? ' l' : ''}" x1="${(c * r0).toFixed(1)}" y1="${(s * r0).toFixed(1)}" x2="${(c * r1).toFixed(1)}" y2="${(s * r1).toFixed(1)}"/>`);
  }
  // the heading tape over the ring
  for (let x = -96; x <= 96; x += 16) parts.push(`<path class="cb-tape" d="M${x} -152v${x % 32 === 0 ? 12 : 7}"/>`);
  // the pitch ladder either side: solid rungs above the horizon, dashed below, each with its number
  for (const y of [-80, -40, 40, 80]) {
    for (const s of [-1, 1]) {
      parts.push(`<path class="cb-lad${y > 0 ? ' dn' : ''}" d="M${s * 150} ${y}h${s * 48}v${y < 0 ? 7 : -7}"/>`);
      parts.push(`<text class="cb-num" x="${s * 214}" y="${y + 4}" text-anchor="middle">${Math.abs(y) / 4}</text>`);
    }
  }
  // under the static parts in index.html (horizon, marker, arc, the progress caret)
  svg.insertAdjacentHTML('afterbegin', parts.join(''));
}

export class CalibScreen {
  private readonly root = el('calib');
  private readonly arc = el<SVGCircleElement>('cb-arc');
  private readonly caret = el<SVGGElement>('cb-sw');
  private shown = 0;
  private target = 0;
  private lastLeap = 0;
  private finishing = false;
  /** Which showing this is, so a clearing timer left from the last one never closes a new one. */
  private run = 0;
  private lastTip = -1;

  constructor() {
    drawReticle(el<SVGSVGElement>('cb-r'));
  }

  get open(): boolean {
    return this.root.classList.contains('on');
  }

  /** Up, at nought: the brackets inset and pulsing, the horizon tilted, and a tip for this mode and screen. */
  show(mode: 'arcade' | 'breakout', touch: boolean): void {
    this.shown = 0;
    this.target = 0;
    this.lastLeap = 0;
    this.finishing = false;
    this.run++;
    this.root.classList.remove('locked', 'ready', 'out');
    this.tip(mode, touch);
    this.paint();
    this.root.classList.add('on');
  }

  /** The calibration's progress, 0 to 1. The gauge follows in stepped leaps and never fills before `ready`. */
  set(p: number): void {
    if (this.finishing) return;
    this.target = Math.max(this.target, Math.min(STEPS - 1, Math.floor(p * STEPS)));
    const now = performance.now();
    if (this.shown < this.target && now - this.lastLeap >= LEAP_MS) {
      this.lastLeap = now;
      this.shown = Math.min(this.target, this.shown + (this.target - this.shown > 3 ? 2 : 1));
      this.paint();
    }
  }

  /** All checks done: the gauge fills, everything flashes teal, then the screen irises out. `clear` runs as it clears. */
  ready(clear: () => void): void {
    if (this.finishing) return;
    this.finishing = true;
    this.shown = STEPS;
    this.paint();
    this.root.classList.add('ready');
    const run = this.run;
    window.setTimeout(() => {
      if (run !== this.run) return;
      this.root.classList.add('out');
      clear();
      window.setTimeout(() => { if (run === this.run) this.root.classList.remove('on', 'out', 'ready', 'locked'); }, OUT_MS);
    }, READY_MS);
  }

  /** One tip that holds for this mode and screen, not the one shown last time. */
  private tip(mode: 'arcade' | 'breakout', touch: boolean): void {
    const fits = TIPS.map((tip, i) => ({ tip, i })).filter(({ tip, i }) => (!tip.mode || tip.mode === mode) && !(touch && tip.touch === null) && i !== this.lastTip);
    const pick = fits[Math.floor(Math.random() * fits.length)];
    const key = el('cb-key'), line = el('cb-tip');
    if (!pick) { key.hidden = true; line.textContent = ''; return; }
    this.lastTip = pick.i;
    const { tip } = pick;
    const text = touch && tip.touch ? tip.touch : tip.text;
    key.hidden = !tip.key || touch;
    key.textContent = tip.key ?? '';
    line.textContent = t(text);
  }

  private paint(): void {
    const pct = Math.round((this.shown / STEPS) * 100);
    el('cb-p').textContent = `${String(Math.min(pct, 99)).padStart(2, '0')}%`;
    if (this.shown >= STEPS) el('cb-p').textContent = '100%';
    el('cb-bar').style.setProperty('--p', String(pct / 100));
    this.arc.style.strokeDasharray = `${pct} 100`;
    this.caret.style.transform = `rotate(${(pct / 100) * 360}deg)`;
    // the brackets snap out to the edges and the horizon levels once the aperture locks
    this.root.classList.toggle('locked', pct >= 25);
    el('cb-s').textContent = t(
      pct >= 100 ? 'Canopy ready // All sensors nominal'
        : pct >= 85 ? 'Gyro stabilisers armed'
          : pct >= 60 ? 'Vector core // Kinematic trajectory synch'
            : pct >= 25 ? 'Aligned // Focal aperture lock'
              : 'Zeroing visor reticle matrix…',
    );
  }
}
