import { FONT, RGB, rgba } from '../ui/palette';
import { RADAR } from '../content/duel';
import type { DuelArena, DuelCell, DuelPlayer } from '../sim/duel/world';

// ── a Duel's scope ────────────────────────────────────────────────────────
// The game's sensor scope (ui/radar.ts) for a Duel: ship-up, so left on the scope is left on the screen. Rock as dots,
// the fence as its oval, the other ship as a red arrowhead while you can see it and a faint ring where it was last
// seen when you can't. Round the outside, compass ticks that turn with the ship and a red arc toward the other ship
// while it is in laser reach. The radar (owner, 25 December: cat and mouse) sweeps round every few seconds: the other
// ship out of sight shows as a fuzzy red contact where the sweep heard it; dust clouds are soft patches; a supply drop is a
// teal diamond, pinned to the rim when it's further out.

/** Units across the scope's radius. */
const REACH = 420;
const BEZEL = 15;

export class DuelScope {
  private cssW = 1;

  constructor(private readonly canvas: HTMLCanvasElement) {
    if (typeof ResizeObserver === 'function') new ResizeObserver(() => this.layout()).observe(canvas);
  }

  layout(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.cssW = Math.max(1, this.canvas.clientWidth);
    this.canvas.width = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
    this.canvas.height = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
  }

  /** `fence` is the fence's half-length and half-width now; `reach` the laser's reach, for the threat arc. */
  draw(me: DuelPlayer, foe: DuelPlayer | null, arena: DuelArena, fence: readonly [number, number], reach: number, sweep = 0, drop: DuelCell | null = null): void {
    const c = this.canvas, g = c.getContext('2d');
    if (!g || !c.width) return;
    const s = me.s, h = s.heading;
    const W = c.width, C = W / 2, dpr = W / this.cssW;
    const R = C - BEZEL * dpr, k = R / REACH;
    // not laid out yet (it was hidden): size it and draw next frame
    if (R <= 4) { this.layout(); return; }
    const fx = Math.cos(h), fz = -Math.sin(h), rx = Math.sin(h), rz = Math.cos(h);
    const to = (x: number, z: number, pin = R - 5 * dpr): [number, number, boolean] => {
      const dx = x - s.x, dz = z - s.z;
      let px = (dx * rx + dz * rz) * k, py = -(dx * fx + dz * fz) * k;
      const d = Math.hypot(px, py), out = d > pin;
      if (out) { px *= pin / d; py *= pin / d; }
      return [C + px, C + py, out];
    };
    g.clearRect(0, 0, W, W);

    // the bezel: ticks that turn with the ship, north, the heading notch, the threat arc
    const Rb = R + 4 * dpr;
    g.save();
    g.translate(C, C);
    const rel = (x: number, z: number) => Math.atan2(-(z - s.z), x - s.x);
    const at = (b: number) => { let d = h - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
    for (let i = 0; i < 36; i++) {
      const a = at((i / 36) * Math.PI * 2) - Math.PI / 2, big = i % 9 === 0;
      const r0 = Rb + (big ? 0 : 2) * dpr, r1 = Rb + (big ? 7 : 5) * dpr;
      g.strokeStyle = rgba(RGB.teal, big ? 0.75 : 0.3); g.lineWidth = dpr;
      g.beginPath(); g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); g.stroke();
    }
    {
      const a = at(Math.PI / 2) - Math.PI / 2, r = Rb - 7 * dpr;
      g.font = `${9 * dpr}px ${FONT.mono}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = `rgb(${RGB.teal})`;
      g.fillText('N', Math.cos(a) * r, Math.sin(a) * r);
    }
    if (foe && foe.alive && foe.hidden === 0) {
      const d = Math.hypot(foe.s.x - s.x, foe.s.z - s.z);
      if (d < reach * 1.4) {
        const a = at(rel(foe.s.x, foe.s.z)) - Math.PI / 2, v = Math.min(1, Math.max(0, 1.4 - d / reach));
        g.strokeStyle = rgba(RGB.red, 0.35 + v * 0.6); g.lineWidth = 2 * dpr;
        g.beginPath(); g.arc(0, 0, Rb + 9.5 * dpr, a - 0.32, a + 0.32); g.stroke();
      }
    }
    g.fillStyle = `rgb(${RGB.teal})`;
    g.beginPath(); g.moveTo(0, -Rb + dpr); g.lineTo(-3.5 * dpr, -Rb - 5 * dpr); g.lineTo(3.5 * dpr, -Rb - 5 * dpr); g.closePath(); g.fill();
    g.restore();

    // the scope
    g.save();
    g.beginPath(); g.arc(C, C, R, 0, Math.PI * 2); g.clip();
    const bg = g.createRadialGradient(C, C, 0, C, C, R);
    bg.addColorStop(0, rgba(RGB.teal, 0.07)); bg.addColorStop(1, rgba(RGB.void, 0.12));
    g.fillStyle = bg; g.fillRect(0, 0, W, W);
    g.strokeStyle = rgba(RGB.teal, 0.3); g.lineWidth = dpr;
    g.setLineDash([2 * dpr, 5 * dpr]);
    for (const f of [1 / 3, 2 / 3]) { g.beginPath(); g.arc(C, C, R * f, 0, Math.PI * 2); g.stroke(); }
    g.setLineDash([]);
    // the fence: its oval, in caution gold
    g.strokeStyle = rgba(RGB.caution, 0.6); g.lineWidth = 1.3 * dpr;
    g.beginPath();
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      const dx = Math.cos(a) * fence[0] - s.x, dz = Math.sin(a) * fence[1] - s.z;
      const px = C + (dx * rx + dz * rz) * k, py = C - (dx * fx + dz * fz) * k;
      if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.stroke();
    // dust: soft patches
    for (const cl of arena.clouds ?? []) {
      const [x, y] = to(cl.x, cl.z, Infinity), rr = cl.r * k;
      if (x + rr < 0 || y + rr < 0 || x - rr > W || y - rr > W) continue;
      const gr = g.createRadialGradient(x, y, 0, x, y, rr);
      gr.addColorStop(0, rgba(RGB.ink, 0.2)); gr.addColorStop(1, rgba(RGB.ink, 0));
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.fill();
    }
    // the radar's sweep: a line turning once a sweep, a faint wake behind it
    {
      const a = (sweep / RADAR.every) * Math.PI * 2 - Math.PI / 2;
      for (let n = 0; n < 6; n++) {
        const b = a - n * 0.06;
        g.strokeStyle = rgba(RGB.teal, 0.28 * (1 - n / 6)); g.lineWidth = dpr;
        g.beginPath(); g.moveTo(C, C); g.lineTo(C + Math.cos(b) * R, C + Math.sin(b) * R); g.stroke();
      }
    }
    // rock
    g.fillStyle = rgba(RGB.ink, 0.34);
    for (const r of arena.rocks) {
      const dx = r.x - s.x, dz = r.z - s.z;
      if (Math.abs(dx) > REACH + r.r || Math.abs(dz) > REACH + r.r) continue;
      const [x, y] = to(r.x, r.z, Infinity);
      g.beginPath(); g.arc(x, y, Math.max(1.2 * dpr, r.r * k), 0, Math.PI * 2); g.fill();
    }
    g.restore();

    // the other ship: an arrowhead where it flies, or a faint ring where it was last seen
    if (foe && foe.alive) {
      if (foe.hidden === 0) {
        const [x, y] = to(foe.s.x, foe.s.z);
        g.save(); g.translate(x, y); g.rotate(at(foe.s.heading));
        g.fillStyle = `rgb(${RGB.red})`;
        g.beginPath(); g.moveTo(0, -5 * dpr); g.lineTo(3.6 * dpr, 4 * dpr); g.lineTo(0, 2 * dpr); g.lineTo(-3.6 * dpr, 4 * dpr); g.closePath(); g.fill();
        g.restore();
      } else if (foe.ping > 0) {
        // a radar contact: a fuzzy red blot, fading, as rough as the sweep heard it
        const [x, y] = to(foe.lastX, foe.lastZ), f = foe.ping / RADAR.fade, rr = (RADAR.blur * k + 4 * dpr);
        const gr = g.createRadialGradient(x, y, 0, x, y, rr);
        gr.addColorStop(0, rgba(RGB.red, 0.75 * f)); gr.addColorStop(1, rgba(RGB.red, 0));
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.fill();
      } else {
        const [x, y] = to(foe.lastX, foe.lastZ);
        g.strokeStyle = rgba(RGB.red, 0.5); g.lineWidth = dpr; g.setLineDash([2 * dpr, 2 * dpr]);
        g.beginPath(); g.arc(x, y, 4 * dpr, 0, Math.PI * 2); g.stroke();
        g.setLineDash([]);
      }
    }
    // the jump gates: small teal rings with a tick out of the face
    for (const wp of arena.warps ?? []) {
      const [x, y, out] = to(wp.x, wp.z);
      if (out) continue;
      g.strokeStyle = rgba(RGB.teal, 0.85); g.lineWidth = 1.3 * dpr;
      g.beginPath(); g.arc(x, y, 3.5 * dpr, 0, Math.PI * 2); g.stroke();
      const fa = at(wp.face) - Math.PI / 2;
      g.beginPath(); g.moveTo(x + Math.cos(fa) * 3.5 * dpr, y + Math.sin(fa) * 3.5 * dpr); g.lineTo(x + Math.cos(fa) * 7 * dpr, y + Math.sin(fa) * 7 * dpr); g.stroke();
    }
    // a supply drop: a teal diamond
    if (drop) {
      const [x, y] = to(drop.x, drop.z), r = 4.5 * dpr;
      g.strokeStyle = `rgb(${RGB.teal})`; g.lineWidth = 1.5 * dpr;
      g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); g.stroke();
    }
    // you, in the middle: the player's steel blue
    g.fillStyle = `rgb(${RGB.amber})`;
    g.beginPath(); g.moveTo(C, C - 5 * dpr); g.lineTo(C + 3.6 * dpr, C + 4 * dpr); g.lineTo(C, C + 2 * dpr); g.lineTo(C - 3.6 * dpr, C + 4 * dpr); g.closePath(); g.fill();
  }
}
