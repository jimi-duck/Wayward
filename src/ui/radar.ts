import { angleDelta } from '../core/math';
import type { Sector } from '../render/sector';
import { ALIEN_TYPES, cloaked, FIRE_RANGE } from '../sim/enemies';
import { LOOSE } from '../sim/pickups';
import { hudLead, IDENT_RANGE, sidePlaces } from '../sim/guide';
import { navPlaces, type NavSym } from '../sim/nav';
import type { World } from '../sim/world';
import { FONT, INK, RGB, rgba } from './palette';

// ── the sensor scope ──────────────────────────────────────────────────────
// Ship-up, so left on the scope is left on the screen. Inside the scope:
// range rings, the camera's field of view as a faint wedge, and every
// contact by kind: hostiles as arrowheads pointing where they fly
// (elites amber), the capital ship as a square, rock by kind (krail-rich
// violet, rare gold, volatile red), bulwarks as shadows, krail crystals,
// repairs and power-ups, our mines, enemy fire, webs, the objective.
// Round the outside, a compass bezel turns with the ship (N stays north),
// and the bezel lights orange-red toward any hostile close enough to fire.
// In the nebula the sensors are down: a shorter reach and static.

/** Units across the scope's radius: 1.0 km. */
const RADAR_RANGE = 100;
const BEZEL = 15;
const ARCS = 24;

const ROCK_DOT: Record<string, string> = {
  basalt: rgba(RGB.ink, 0.34), iron: rgba(RGB.amber, 0.55), rich: INK.cyrite, volatile: rgba(RGB.alert, 0.85), rare: INK.amberHi,
};

export class Radar {
  private readonly threat = new Float32Array(ARCS);
  private readonly still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** Until when the Jump Gate's bearing is ringed (performance.now ms). */
  private pingUntil = 0;
  private pingFrom = 0;

  /** The scope's width in CSS pixels, read at layout: reading it each draw forced the page's layout (docs/PERF.md, pass 17). */
  private cssW = 1;

  constructor(private readonly canvas: HTMLCanvasElement) {
    // the scope changes size with the compact HUD and the touch layout as well as the window
    if (typeof ResizeObserver === 'function') new ResizeObserver(() => this.layout()).observe(canvas);
  }

  /** Ring the Jump Gate's bearing on the scope for a few seconds: the tank can make the jump now. */
  ping(secs: number): void {
    this.pingFrom = performance.now();
    this.pingUntil = this.pingFrom + secs * 1000;
  }

  /** Size the backing store to the element. */
  layout(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.cssW = Math.max(1, this.canvas.clientWidth);
    this.canvas.width = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
    this.canvas.height = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
  }

  /** The reach the scope is drawing at, in world units. */
  reach(world: World): number {
    return world.sensorsDown ? RADAR_RANGE * 0.45 : RADAR_RANGE;
  }

  draw(world: World, sector: Sector, target: number | null): void {
    const c = this.canvas, g = c.getContext('2d');
    if (!g || !c.width) return;
    const s = sector.shipNow, h = s.heading;
    const reach = this.reach(world);
    const W = c.width, C = W / 2, dpr = W / this.cssW;
    const R = C - BEZEL * dpr, k = R / reach;
    const fx = Math.cos(h), fz = -Math.sin(h), rx = Math.sin(h), rz = Math.cos(h);
    const to = (x: number, z: number, pin = R - 5 * dpr): [number, number, boolean] => {
      const dx = x - s.x, dz = z - s.z;
      let px = (dx * rx + dz * rz) * k, py = -(dx * fx + dz * fz) * k;
      const d = Math.hypot(px, py), out = d > pin;
      if (out) { px *= pin / d; py *= pin / d; }
      return [C + px, C + py, out];
    };
    const HUD = RGB.teal;
    g.clearRect(0, 0, W, W);

    // ── the bezel: compass ticks that turn with the ship, N/E/S/W, the threat ring
    const Rb = R + 4 * dpr;
    g.save();
    g.translate(C, C);
    // a world bearing (heading convention) sits at this angle from the top of the scope
    const at = (bearing: number) => -angleDelta(h, bearing);
    // 36 ticks, a longer one at each point of the compass
    for (let i = 0; i < 36; i++) {
      const a = at((i / 36) * Math.PI * 2) - Math.PI / 2;
      const big = i % 9 === 0;
      const r0 = Rb + (big ? 0 : 2) * dpr, r1 = Rb + (big ? 7 : 5) * dpr;
      g.strokeStyle = big ? rgba(RGB.teal, 0.75) : rgba(RGB.teal, 0.3);
      g.lineWidth = dpr;
      g.beginPath(); g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); g.stroke();
    }
    // north, the one letter
    {
      const a = at(Math.PI / 2) - Math.PI / 2, r = Rb - 7 * dpr;
      g.font = `${10 * dpr}px ${FONT.mono}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = `rgb(${HUD})`;
      g.fillText('N', Math.cos(a) * r, Math.sin(a) * r);
    }
    // threat: each slice of the ring lights toward a hostile in firing range, brighter the closer
    this.threat.fill(0);
    if (!world.sensorsDown) {
      for (const a of world.aliens) {
        if (cloaked(a) || ALIEN_TYPES[a.kind].fire === 'none') continue;
        const d = Math.hypot(a.x - s.x, a.z - s.z), range = FIRE_RANGE * a.rgK;
        if (d > range) continue;
        const rel = at(Math.atan2(-(a.z - s.z), a.x - s.x));
        const slot = ((Math.round((rel / (Math.PI * 2)) * ARCS) % ARCS) + ARCS) % ARCS;
        this.threat[slot] = Math.max(this.threat[slot]!, 1 - d / range);
      }
      const b = world.command.boss;
      if (b && !b.arriving && b.cloak < 0.5) {
        const rel = at(Math.atan2(-(b.z - s.z), b.x - s.x));
        const slot = ((Math.round((rel / (Math.PI * 2)) * ARCS) % ARCS) + ARCS) % ARCS;
        this.threat[slot] = 1;
      }
    }
    g.lineWidth = 2 * dpr;
    for (let i = 0; i < ARCS; i++) {
      const v = this.threat[i]!;
      const a = (i / ARCS) * Math.PI * 2 - Math.PI / 2, half = Math.PI / ARCS - 0.03;
      g.strokeStyle = v > 0 ? rgba(RGB.red, 0.35 + v * 0.6) : 'transparent';
      g.beginPath(); g.arc(0, 0, Rb + 9.5 * dpr, a - half, a + half); g.stroke();
    }
    // where to go: a yellow arrowhead on the ring along its bearing, larger than the rest; the other places are small blue diamonds
    const bk = world.bk;
    const lead = world.alive ? hudLead(world) : null;
    // in the Story the places carry the Navigation screen's symbols (sim/nav.ts), small, on the ring
    const story = bk && world.mode === 'breakout';
    const isLead = (x: number, z: number) => !!lead && Math.abs(lead.x - x) < 0.5 && Math.abs(lead.z - z) < 0.5;
    if (story) {
      for (const p of navPlaces(world)) {
        if (isLead(p.x, p.z)) continue;
        const a = at(Math.atan2(-(p.z - s.z), p.x - s.x)) - Math.PI / 2, r = Rb + 9.5 * dpr;
        drawSym(g, p.sym, Math.cos(a) * r, Math.sin(a) * r, 3.4 * dpr, dpr, false);
      }
    } else for (const wp of sidePlaces(world, lead)) {
      const a = at(Math.atan2(-(wp.z - s.z), wp.x - s.x)) - Math.PI / 2, r = Rb + 9.5 * dpr, sz = 4 * dpr;
      g.save(); g.translate(Math.cos(a) * r, Math.sin(a) * r); g.rotate(Math.PI / 4);
      g.fillStyle = INK.amberHi;
      g.fillRect(-sz / 2, -sz / 2, sz, sz);
      g.restore();
    }
    if (lead) {
      const a = at(Math.atan2(-(lead.z - s.z), lead.x - s.x)) - Math.PI / 2, r = Rb + 9.5 * dpr, sz = 5.5 * dpr;
      g.save(); g.translate(Math.cos(a) * r, Math.sin(a) * r); g.rotate(a + Math.PI / 2);
      g.fillStyle = INK.goal;
      g.beginPath(); g.moveTo(0, -sz * 1.2); g.lineTo(sz, sz * 0.8); g.lineTo(0, sz * 0.2); g.lineTo(-sz, sz * 0.8); g.closePath(); g.fill();
      g.restore();
    }
    // the Jump Gate, ringed for a few seconds once the tank can make the jump: a ring that opens and fades (still, with reduced motion)
    if (bk && performance.now() < this.pingUntil) {
      const gate = world.seenPlaces().find((p) => p.kind === 'lane');
      if (gate) {
        const a = at(Math.atan2(-(gate.z - s.z), gate.x - s.x)) - Math.PI / 2, r = Rb + 9.5 * dpr;
        const ph = this.still ? 0.4 : ((performance.now() - this.pingFrom) / 1000) % 1;
        g.save(); g.translate(Math.cos(a) * r, Math.sin(a) * r);
        g.strokeStyle = rgba(RGB.teal, this.still ? 0.9 : 1 - ph); g.lineWidth = 2 * dpr;
        g.beginPath(); g.arc(0, 0, (6 + 9 * ph) * dpr, 0, Math.PI * 2); g.stroke();
        g.restore();
      }
    }
    // the heading index: a notch at the top, where the nose points
    g.fillStyle = `rgb(${HUD})`;
    g.beginPath(); g.moveTo(0, -Rb + 1 * dpr); g.lineTo(-3.5 * dpr, -Rb - 5 * dpr); g.lineTo(3.5 * dpr, -Rb - 5 * dpr); g.closePath(); g.fill();
    g.restore();

    // ── the scope
    g.save();
    g.beginPath(); g.arc(C, C, R, 0, Math.PI * 2); g.clip();
    const bg = g.createRadialGradient(C, C, 0, C, C, R);
    bg.addColorStop(0, rgba(RGB.teal, 0.07)); bg.addColorStop(1, rgba(RGB.void, 0.12));
    g.fillStyle = bg; g.fillRect(0, 0, W, W);
    // two dashed rings at two thirds and a third
    g.strokeStyle = rgba(RGB.teal, 0.3); g.lineWidth = dpr;
    g.setLineDash([2 * dpr, 5 * dpr]);
    for (const f of [1 / 3, 2 / 3]) { g.beginPath(); g.arc(C, C, R * f, 0, Math.PI * 2); g.stroke(); }
    g.setLineDash([]);
    // the sweep: a faint wedge, one turn in four seconds (still under reduced motion)
    if (!this.still) {
      const sw = ((performance.now() / 4000) % 1) * Math.PI * 2 - Math.PI / 2, tail = Math.PI / 3;
      g.fillStyle = rgba(RGB.teal, 0.07);
      g.beginPath(); g.moveTo(C, C); g.arc(C, C, R, sw - tail, sw); g.closePath(); g.fill();
      g.strokeStyle = rgba(RGB.teal, 0.28);
      g.beginPath(); g.moveTo(C, C); g.lineTo(C + Math.cos(sw) * R, C + Math.sin(sw) * R); g.stroke();
    }

    // what the camera sees: the horizontal field of view, from the ship
    const cam = sector.camera;
    const hf = Math.atan(Math.tan((cam.fov * Math.PI) / 360) * cam.aspect);
    g.fillStyle = rgba(RGB.ink, 0.045);
    g.beginPath(); g.moveTo(C, C); g.arc(C, C, R, -Math.PI / 2 - hf, -Math.PI / 2 + hf); g.closePath(); g.fill();
    g.strokeStyle = rgba(RGB.ink, 0.12);
    for (const a of [-hf, hf]) { g.beginPath(); g.moveTo(C, C); g.lineTo(C + Math.sin(a) * R, C - Math.cos(a) * R); g.stroke(); }

    // the way to go: a dashed amber line from the ship to the objective, pinned at the rim when it is further than the scope reaches
    if (lead) {
      const [gx, gy] = to(lead.x, lead.z);
      g.strokeStyle = rgba(RGB.amber, 0.45); g.lineWidth = 1.2 * dpr;
      g.setLineDash([4 * dpr, 4 * dpr]);
      g.beginPath(); g.moveTo(C, C); g.lineTo(gx, gy); g.stroke();
      g.setLineDash([]);
    }
    // the field
    g.fillStyle = rgba(RGB.ink, 0.1); g.strokeStyle = rgba(RGB.amber, 0.55); g.lineWidth = dpr; // armoured rock: ringed in caution gold, as in flight
    for (const b of world.field.bulwarks) {
      const [x, y, out] = to(b.x, b.z, R + b.r * k);
      if (out) continue;
      g.beginPath(); g.arc(x, y, Math.max(3 * dpr, b.r * k), 0, Math.PI * 2); g.fill(); g.stroke();
    }
    for (const r of world.field.rocks) {
      const [x, y, out] = to(r.x, r.z);
      if (out) continue;
      g.fillStyle = ROCK_DOT[r.kind] ?? ROCK_DOT.basalt!;
      g.beginPath(); g.arc(x, y, Math.max((r.kind === 'rich' ? 2.2 : 1.2) * dpr, r.r * k), 0, Math.PI * 2); g.fill();
    }
    for (const p of world.pickups) {
      if (!LOOSE.has(p.kind)) continue;
      const [x, y, out] = to(p.x, p.z);
      g.fillStyle = p.kind === 'crystal' ? INK.krail : p.kind === 'cyrite' ? INK.cyrite : p.kind === 'ore' ? rgba(RGB.krail, 0.8) : rgba(RGB.teal, 0.8);
      if (!out) g.fillRect(x - 0.8 * dpr, y - 0.8 * dpr, 1.6 * dpr, 1.6 * dpr);
    }
    // the port and the Jump Gate, when they are in the scope's reach
    if (bk && world.mode === 'breakout') {
      for (const p of navPlaces(world)) {
        const [x, y, out] = to(p.x, p.z);
        if (out) continue;
        drawSym(g, p.sym, x, y, 5 * dpr, dpr, isLead(p.x, p.z));
      }
    } else if (bk) {
      for (const wp of world.seenPlaces()) {
        const [x, y, out] = to(wp.x, wp.z);
        if (out) continue;
        g.strokeStyle = wp.kind === 'relay' || wp.kind === 'story' || wp.kind === 'poi' || (wp.kind === 'port' && world.portMood !== 'alert' && world.portMood !== 'shut') ? INK.teal : INK.amber; g.lineWidth = 1.5 * dpr;
        g.beginPath(); g.moveTo(x, y - 5 * dpr); g.lineTo(x + 5 * dpr, y); g.lineTo(x, y + 5 * dpr); g.lineTo(x - 5 * dpr, y); g.closePath(); g.stroke();
        g.beginPath(); g.arc(x, y, Math.max(3 * dpr, wp.r * k), 0, Math.PI * 2); g.stroke();
      }
    }
    // the Custody's relay post: a small amber mark while it scans, gone once jammed
    const rp = world.traffic?.relayPost;
    if (bk && rp && world.runTime >= rp.jammedUntil) {
      const [x, y, out] = to(rp.x, rp.z);
      if (!out) { g.strokeStyle = INK.amber; g.lineWidth = dpr; g.strokeRect(x - 2.5 * dpr, y - 2.5 * dpr, 5 * dpr, 5 * dpr); }
    }
    // the Dust Market: a small teal square while it has stock
    const mk = world.market;
    if (bk && mk && mk.deals > 0) {
      const [x, y, out] = to(mk.x, mk.z);
      if (!out) { g.strokeStyle = INK.teal; g.lineWidth = dpr; g.strokeRect(x - 2.5 * dpr, y - 2.5 * dpr, 5 * dpr, 5 * dpr); }
    }
    // the raider den, once it has shown: a small red square (a threat); the Thren seed: a small teal diamond
    const dn = world.den;
    if (bk && dn && dn.seen && dn.state !== 'moving') {
      const [x, y, out] = to(dn.x, dn.z);
      if (!out) { g.strokeStyle = rgba(RGB.red, 0.8); g.lineWidth = dpr; g.strokeRect(x - 2.5 * dpr, y - 2.5 * dpr, 5 * dpr, 5 * dpr); }
    }
    const sd = world.thrSeed;
    if (bk && sd && sd.state !== 'dead') {
      const [x, y, out] = to(sd.x, sd.z);
      if (!out) { g.strokeStyle = INK.teal; g.lineWidth = dpr; g.beginPath(); g.moveTo(x, y - 3 * dpr); g.lineTo(x + 3 * dpr, y); g.lineTo(x, y + 3 * dpr); g.lineTo(x - 3 * dpr, y); g.closePath(); g.stroke(); }
    }
    // the repair gantry: a small teal square until it is spent
    const gn = world.gantry;
    if (bk && gn && gn.uses > 0) {
      const [x, y, out] = to(gn.x, gn.z);
      if (!out) { g.strokeStyle = INK.teal; g.lineWidth = dpr; g.strokeRect(x - 2.5 * dpr, y - 2.5 * dpr, 5 * dpr, 5 * dpr); }
    }
    g.fillStyle = rgba(RGB.red, 0.16);
    for (const w of world.webs) { const [x, y] = to(w.x, w.z); g.beginPath(); g.arc(x, y, w.r * k, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = rgba(RGB.red, 0.6); g.lineWidth = dpr;
    for (const st of world.strikes) {
      const [x, y, out] = to(st.x, st.z);
      if (!out) { g.beginPath(); g.arc(x, y, Math.max(2 * dpr, st.r * k), 0, Math.PI * 2); g.stroke(); }
    }
    g.fillStyle = rgba(RGB.amber, 0.85);
    for (const m of world.sys.mines) { const [x, y, out] = to(m.x, m.z); if (!out) g.fillRect(x - dpr, y - dpr, 2 * dpr, 2 * dpr); }

    // the objective: a diamond, and the circle that matters
    const e = world.encounter;
    if (e && !e.done && e.r > 0) {
      const [x, y] = to(e.x, e.z);
      g.strokeStyle = INK.amber; g.lineWidth = 1.5 * dpr;
      g.beginPath(); g.moveTo(x, y - 5 * dpr); g.lineTo(x + 5 * dpr, y); g.lineTo(x, y + 5 * dpr); g.lineTo(x - 5 * dpr, y); g.closePath(); g.stroke();
      g.strokeStyle = rgba(RGB.amber, 0.35); g.lineWidth = dpr;
      g.beginPath(); g.arc(x, y, e.r * k, 0, Math.PI * 2); g.stroke();
    }

    // hostiles: arrowheads pointing where they fly
    for (const a of world.aliens) {
      if (cloaked(a)) continue;
      const [x, y, out] = to(a.x, a.z);
      // red is for a hull attacking you; far or idle contacts stay grey
      const grey = a.kind === 'freighter' || !!a.ward || !world.committed(a) || Math.hypot(a.x - world.ship.x, a.z - world.ship.z) > IDENT_RANGE;
      g.fillStyle = out ? (grey ? rgba(RGB.white, 0.4) : rgba(RGB.red, 0.5)) : grey ? INK.white2 : a.elite ? INK.redText : INK.red;
      g.save(); g.translate(x, y); g.rotate(-(a.face - h));
      const role = ALIEN_TYPES[a.kind].role;
      const sz = (role === 'cruiser' || a.kind === 'freighter' ? 4.6 : 3.4) * dpr;
      g.beginPath(); g.moveTo(sz * 1.35, 0); g.lineTo(-sz, sz * 0.9); g.lineTo(-sz * 0.5, 0); g.lineTo(-sz, -sz * 0.9); g.closePath(); g.fill();
      g.restore();
      if (a.id === target && !out) this.bracket(g, x, y, 6 * dpr, dpr, INK.red);
    }
    // the contact at Northfold (sim/ghost.ts): a faint white ring, never a hull
    if (world.ghost) {
      const [x, y, out] = to(world.ghost.x, world.ghost.z);
      g.strokeStyle = rgba(RGB.white, out ? 0.3 : 0.55); g.lineWidth = dpr;
      g.setLineDash([2 * dpr, 2 * dpr]);
      g.beginPath(); g.arc(x, y, 4 * dpr, 0, Math.PI * 2); g.stroke();
      g.setLineDash([]);
    }
    // Calloway's ship, in sight and never fought (sim/patience.ts): the boss's square, hollow; grey once it has stood aside
    if (world.patience) {
      const [x, y, out] = to(world.patience.x, world.patience.z);
      const aside = world.patience.aside;
      g.strokeStyle = out ? rgba(aside ? RGB.white : RGB.red, 0.45) : aside ? INK.white2 : INK.red; g.lineWidth = 1.5 * dpr;
      g.strokeRect(x - 5 * dpr, y - 5 * dpr, 10 * dpr, 10 * dpr);
    }
    const b = world.command.boss;
    if (b && b.cloak < 0.5) {
      const [x, y] = to(b.x, b.z);
      g.strokeStyle = INK.red; g.lineWidth = 2 * dpr;
      g.strokeRect(x - 5.5 * dpr, y - 5.5 * dpr, 11 * dpr, 11 * dpr);
      g.fillStyle = rgba(RGB.red, 0.35);
      g.fillRect(x - 3 * dpr, y - 3 * dpr, 6 * dpr, 6 * dpr);
    }
    g.fillStyle = rgba(RGB.alertText, 0.85);
    for (const sh of world.shots) { const [x, y, out] = to(sh.x, sh.z); if (!out) g.fillRect(x - 0.9 * dpr, y - 0.9 * dpr, 1.8 * dpr, 1.8 * dpr); }
    for (const p of world.pickups) {
      if (LOOSE.has(p.kind)) continue;
      const [x, y] = to(p.x, p.z);
      g.fillStyle = p.kind === 'repair' ? INK.teal : INK.amber;
      g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillRect(-2.2 * dpr, -2.2 * dpr, 4.4 * dpr, 4.4 * dpr); g.restore();
    }
    // the target, if it is rock (hulls are bracketed above)
    if (target !== null) {
      const rock = world.field.find(target);
      if (rock) { const [x, y, out] = to(rock.x, rock.z); if (!out) this.bracket(g, x, y, 5 * dpr, dpr, rgba(RGB.ink, 0.85)); }
    }

    if (world.sensorsDown) {
      // sensors down: static over the scope
      for (let i = 0; i < 110; i++) {
        g.fillStyle = rgba(RGB.ink, Math.random() * 0.22);
        g.fillRect(Math.random() * W, Math.random() * W, 1.5 * dpr, 1.5 * dpr);
      }
    }
    g.restore();

    // the rim, and our ship in the middle
    g.strokeStyle = rgba(RGB.teal, 0.55); g.lineWidth = dpr;
    g.beginPath(); g.arc(C, C, R, 0, Math.PI * 2); g.stroke();
    g.fillStyle = INK.paper;
    g.beginPath(); g.moveTo(C, C - 6 * dpr); g.lineTo(C + 4 * dpr, C + 4.5 * dpr); g.lineTo(C, C + 2 * dpr); g.lineTo(C - 4 * dpr, C + 4.5 * dpr); g.closePath(); g.fill();
  }

  /** Four small corner ticks round a blip. */
  private bracket(g: CanvasRenderingContext2D, x: number, y: number, r: number, dpr: number, col: string): void {
    const l = r * 0.55;
    g.strokeStyle = col; g.lineWidth = dpr;
    g.beginPath();
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      g.moveTo(x + sx * r, y + sy * (r - l)); g.lineTo(x + sx * r, y + sy * r); g.lineTo(x + sx * (r - l), y + sy * r);
    }
    g.stroke();
  }
}

/** A Navigation symbol on the scope: story an amber diamond (filled when it is the course), dock a teal diamond, hostile a red triangle, signal a white circle. */
function drawSym(g: CanvasRenderingContext2D, sym: NavSym, x: number, y: number, sz: number, dpr: number, on: boolean): void {
  g.lineWidth = 1.3 * dpr;
  g.beginPath();
  if (sym === 'hostile') { g.moveTo(x, y - sz); g.lineTo(x + sz * 0.95, y + sz * 0.72); g.lineTo(x - sz * 0.95, y + sz * 0.72); g.closePath(); }
  else if (sym === 'signal') g.arc(x, y, sz * 0.78, 0, Math.PI * 2);
  else { g.moveTo(x, y - sz); g.lineTo(x + sz, y); g.lineTo(x, y + sz); g.lineTo(x - sz, y); g.closePath(); }
  if (sym === 'story') {
    if (on) { g.fillStyle = INK.goal; g.fill(); }
    else { g.strokeStyle = rgba(RGB.white, 0.5); g.stroke(); }
    return;
  }
  g.strokeStyle = sym === 'dock' ? INK.teal : sym === 'hostile' ? INK.red : INK.white;
  g.stroke();
}
