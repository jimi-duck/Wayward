import { RGB, rgba } from '../ui/palette';
import { place, type Track } from '../sim/race/track';
import type { RaceState } from '../sim/race/world';

// ── the race's map ─────────────────────────────────────────────────────────
// The whole track from above, the same way up all race (a map you learn, not a scope that turns): the lane as a thin
// teal line, the start line a white tick, every racer a dot. Yours is steel blue and larger, the other pilot's an open
// steel-blue ring, the bots' quiet ink. Drawn on a canvas each frame; the track's outline is drawn once.

const PAD = 10;

export class RaceMap {
  private track: Track | null = null;
  private outline: HTMLCanvasElement | null = null;
  private cssW = 1;
  private k = 1;
  private ox = 0;
  private oz = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    if (typeof ResizeObserver === 'function') new ResizeObserver(() => this.layout()).observe(canvas);
  }

  setTrack(t: Track): void { this.track = t; this.layout(); }

  layout(): void {
    const c = this.canvas, dpr = Math.min(2, window.devicePixelRatio || 1);
    this.cssW = Math.max(1, c.clientWidth);
    c.width = Math.max(1, Math.round(c.clientWidth * dpr));
    c.height = Math.max(1, Math.round(c.clientHeight * dpr));
    const t = this.track;
    if (!t || c.width < 8) return;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < t.n; i++) { x0 = Math.min(x0, t.x[i]!); x1 = Math.max(x1, t.x[i]!); z0 = Math.min(z0, t.z[i]!); z1 = Math.max(z1, t.z[i]!); }
    const pad = PAD * dpr;
    this.k = Math.min((c.width - pad * 2) / Math.max(1, x1 - x0), (c.height - pad * 2) / Math.max(1, z1 - z0));
    this.ox = (c.width - (x1 - x0) * this.k) / 2 - x0 * this.k;
    this.oz = (c.height - (z1 - z0) * this.k) / 2 - z0 * this.k;
    // the outline, once: a soft dark band under a thin teal line
    const o = document.createElement('canvas');
    o.width = c.width; o.height = c.height;
    const g = o.getContext('2d')!;
    // the lane, broken where a warp jumps it (no lane between its gates)
    const path = (): void => {
      g.beginPath();
      let pen = false;
      for (let i = 0; i <= t.n; i++) {
        const j = i % t.n, x = t.x[j]! * this.k + this.ox, y = t.z[j]! * this.k + this.oz;
        if (t.warp[j]) { pen = false; continue; }
        if (pen) g.lineTo(x, y); else g.moveTo(x, y);
        pen = true;
      }
    };
    g.lineJoin = 'round';
    path(); g.strokeStyle = rgba(RGB.void, 0.55); g.lineWidth = 7 * dpr; g.stroke();
    path(); g.strokeStyle = rgba(RGB.teal, 0.7); g.lineWidth = 1.6 * dpr; g.stroke();
    const a = place(t, 0, -t.half[0]!), b = place(t, 0, t.half[0]!);
    g.beginPath(); g.moveTo(a.x * this.k + this.ox, a.z * this.k + this.oz); g.lineTo(b.x * this.k + this.ox, b.z * this.k + this.oz);
    g.strokeStyle = rgba(RGB.white, 0.9); g.lineWidth = 2 * dpr; g.stroke();
    // a warp's two gates, small teal rings; a fence or a freighter crossing, a short gold bar across the lane
    for (const w of t.warps) for (const i of [w.i0, w.i1]) {
      g.beginPath(); g.arc(t.x[i]! * this.k + this.ox, t.z[i]! * this.k + this.oz, 3.4 * dpr, 0, Math.PI * 2);
      g.strokeStyle = rgba(RGB.teal, 0.95); g.lineWidth = 1.6 * dpr; g.stroke();
    }
    // a freighter crossing the same, a little longer: the freighter lane runs on past the edges
    for (const f of [...t.fences, ...t.crossers.map((c) => ({ i: c.i, long: true }))]) {
      const w = 'long' in f ? 2.2 : 1.6, p = place(t, f.i, -t.half[f.i]! * w), q = place(t, f.i, t.half[f.i]! * w);
      g.beginPath(); g.moveTo(p.x * this.k + this.ox, p.z * this.k + this.oz); g.lineTo(q.x * this.k + this.ox, q.z * this.k + this.oz);
      g.strokeStyle = rgba(RGB.caution, 0.95); g.lineWidth = 2 * dpr; g.stroke();
    }
    // inside a wreck or a moon: the lane boxed in, a wide grey band under it
    g.strokeStyle = rgba(RGB.white, 0.22); g.lineWidth = 6.5 * dpr;
    for (let i = 0; i < t.n; i++) {
      if (!t.hall[i] || t.hall[(i + t.n - 1) % t.n]) continue;
      g.beginPath(); g.moveTo(t.x[i]! * this.k + this.ox, t.z[i]! * this.k + this.oz);
      for (let j = i, k = 0; t.hall[j] && k < t.n; j = (j + 1) % t.n, k++) g.lineTo(t.x[j]! * this.k + this.ox, t.z[j]! * this.k + this.oz);
      g.stroke();
    }
    // ice: the lane drawn again in pale frost where a patch lies; a blast charge, a small gold ring where it sits
    g.strokeStyle = rgba(RGB.white, 0.55); g.lineWidth = 3.4 * dpr;
    for (let i = 0; i < t.n; i++) {
      if (!t.icy[i] || t.icy[(i + t.n - 1) % t.n]) continue;
      g.beginPath(); g.moveTo(t.x[i]! * this.k + this.ox, t.z[i]! * this.k + this.oz);
      for (let j = i, k = 0; t.icy[j] && k < t.n; j = (j + 1) % t.n, k++) g.lineTo(t.x[j]! * this.k + this.ox, t.z[j]! * this.k + this.oz);
      g.stroke();
    }
    // gas: a wide soft haze over the lane; a crystal pillar, a small pale dot where it stands
    g.strokeStyle = rgba(RGB.white, 0.13); g.lineWidth = 10 * dpr;
    for (let i = 0; i < t.n; i++) {
      if (!t.gas[i] || t.gas[(i + t.n - 1) % t.n]) continue;
      g.beginPath(); g.moveTo(t.x[i]! * this.k + this.ox, t.z[i]! * this.k + this.oz);
      for (let j = i, k = 0; t.gas[j] && k < t.n; j = (j + 1) % t.n, k++) g.lineTo(t.x[j]! * this.k + this.ox, t.z[j]! * this.k + this.oz);
      g.stroke();
    }
    for (const k of t.pillars) {
      g.beginPath(); g.arc(k.x * this.k + this.ox, k.z * this.k + this.oz, 1.6 * dpr, 0, Math.PI * 2);
      g.fillStyle = rgba(RGB.white, 0.9); g.fill();
    }
    for (const b of t.blasts) {
      const p = place(t, b.i, b.lat);
      g.beginPath(); g.arc(p.x * this.k + this.ox, p.z * this.k + this.oz, 2.6 * dpr, 0, Math.PI * 2);
      g.strokeStyle = rgba(RGB.caution, 0.95); g.lineWidth = 1.4 * dpr; g.stroke();
    }
    // a shortcut: a dotted gold line across the inside of its bend
    for (const c of t.cuts) {
      const p = place(t, c.i0, c.side * t.half[c.i0]!), q = place(t, c.i1, c.side * t.half[c.i1]!);
      g.beginPath(); g.moveTo(p.x * this.k + this.ox, p.z * this.k + this.oz); g.lineTo(q.x * this.k + this.ox, q.z * this.k + this.oz);
      g.setLineDash([2 * dpr, 2.5 * dpr]); g.strokeStyle = rgba(RGB.caution, 0.8); g.lineWidth = 1.4 * dpr; g.stroke(); g.setLineDash([]);
    }
    this.outline = o;
  }

  draw(st: RaceState, me: number): void {
    const c = this.canvas, g = c.getContext('2d');
    if (!g || !this.track) return;
    if (!this.outline || this.outline.width !== c.width) this.layout();
    if (!this.outline) return;
    const dpr = c.width / this.cssW;
    g.clearRect(0, 0, c.width, c.height);
    g.drawImage(this.outline, 0, 0);
    // the bots first, then the other pilot, then you on top
    const draw = (i: number): void => {
      const r = st.racers[i];
      if (!r) return;
      const x = r.s.x * this.k + this.ox, y = r.s.z * this.k + this.oz;
      g.beginPath();
      if (i === me) {
        g.arc(x, y, 4.2 * dpr, 0, Math.PI * 2);
        g.fillStyle = rgba(RGB.amber, 1); g.fill();
        g.lineWidth = 1.2 * dpr; g.strokeStyle = rgba(RGB.white, 0.9); g.stroke();
      } else if (!r.bot) {
        g.arc(x, y, 3.6 * dpr, 0, Math.PI * 2);
        g.lineWidth = 1.8 * dpr; g.strokeStyle = rgba(RGB.amber, 1); g.stroke();
      } else {
        g.arc(x, y, 2.6 * dpr, 0, Math.PI * 2);
        g.fillStyle = rgba(RGB.ink, 0.8); g.fill();
      }
    };
    st.racers.forEach((r, i) => { if (r?.bot) draw(i); });
    st.racers.forEach((r, i) => { if (r && !r.bot && i !== me) draw(i); });
    draw(me);
  }
}
