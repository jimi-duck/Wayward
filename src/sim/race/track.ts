import { FLARE, FREIGHT, MOVER, RACE, type Lift, type MoverDef, type TrackDef } from '../../content/race';
import { datan2, dcos, dsin } from '../../core/dmath';

// ── a race track, built once from its row in content/race.ts ───────────────
// The path (straights and bends, like a turtle) is laid down as a fine polyline, then laid out again as samples `STEP`
// units apart from the start line, so the bots, the minimap, the buoys and every racer's progress read the same line.
// Built from +, *, /, square roots and dmath only (exact on every engine), so two devices in an online race build the
// same track to the last bit.
//
// Directions: the play plane is XZ; heading 0 faces +X, a quarter turn faces -Z (sim/ship.ts). Across the lane, plus is
// the racer's right: `rx, rz` = (-tz, tx).

export const STEP = 2;

export interface TrackStrip { /** First and last sample. */ i0: number; i1: number; /** Centre across the lane (units, right +) and width. */ off: number; w: number; }
export interface TrackRock { x: number; z: number; r: number; }
/** A crystal pillar on the lane: a rock with its sample and how far across the lane it stands (right +). */
export interface TrackPillar extends TrackRock { i: number; lat: number; }
/** A mover (MoverDef) at its sample: where it is across the lane comes from moverAt. */
export interface TrackMover { i: number; kind: MoverDef['kind']; r: number; period: number; phase: number; off: number; amp: number; look?: 'pod' }
/** A flare's stretch (FlareDef): its first and last samples, its beat and which way it blows (1 right, -1 left). */
export interface TrackFlare { i0: number; i1: number; period: number; phase: number; dir: 1 | -1 }
export interface GridSpot { x: number; z: number; heading: number; }

export interface Track {
  def: TrackDef;
  /** Samples round the loop, and the lap's length (n * STEP). */
  n: number;
  len: number;
  x: Float64Array; z: Float64Array;
  /** Unit tangent along the race. */
  tx: Float64Array; tz: Float64Array;
  /** Half the lane's width. */
  half: Float64Array;
  /** How hard the line turns here: radians a unit, plus for a right-hander. */
  bend: Float64Array;
  /** The racing line: how far across the lane (right +) a good racer holds at each sample, inside of the bends. */
  line: Float64Array;
  /** The rings' samples, the line first. */
  rings: number[];
  strips: TrackStrip[];
  rocks: TrackRock[];
  /** The crates: five across the lane in each row. */
  crates: TrackCrate[];
  /** 1 where the line runs through a warp (no lane: a jump gate at each end), and each warp's first sample and the
   *  first sample after it (the exit gate). */
  warp: Uint8Array;
  warps: TrackWarp[];
  fences: TrackFence[];
  /** The shortcuts, and at each sample the side its rail stands open on (-1 left, 1 right, 0 shut). */
  cuts: TrackCut[];
  /** The freighter lanes across the track. */
  crossers: TrackCross[];
  /** The blast charges, and 1 at each sample on ice. */
  blasts: TrackBlast[];
  icy: Uint8Array;
  /** At each sample: 1 inside a wreck (HallDef), 2 in a moon's bore, 3 in its hollow (BoreDef); drawing only. */
  hall: Uint8Array;
  /** 1 at each sample in gas (GasDef; drawing only), and the crystal pillars on the lane (solid, as rocks). */
  gas: Uint8Array;
  pillars: TrackPillar[];
  /** Reef tendrils and comet ice moving across the lane (MoverDef); solid, as rocks, wherever moverAt has them. */
  movers: TrackMover[];
  /** The flares' stretches (FlareDef), first sample to the last. */
  flares: TrackFlare[];
  /** Round a black hole (WellDef): at each sample the side the hole is on (-1 left, 1 right, 0 none); that side's rail
   *  stands open (`open`). `hole` is where it sits, at the bend's centre, and how far that is from the middle of the lane. */
  well: Int8Array;
  hole: { x: number; z: number; r: number } | null;
  /** The Threshold's bend (ThresholdDef): its first and last samples, and its centre and radius (the ring stands across
   *  the bend's ends). Only the drawing reads it. */
  threshold: { i0: number; i1: number; x: number; z: number; r: number } | null;
  open: Int8Array;
  /** The grid's places, front first. */
  grid: GridSpot[];
  /** The ribbon (content/race.ts Lift), for the drawing only: the lane's height at each sample and how far it has rolled
   *  round its centre line (radians, plus leans right; a twist runs on past a whole turn). All nothing on a flat track. */
  y: Float64Array;
  roll: Float64Array;
  flat: boolean;
}

export interface TrackCrate { x: number; z: number; i: number; lat: number }
export interface TrackWarp { i0: number; i1: number }
export interface TrackFence { i: number; period: number; phase: number; flip?: true; door?: true }
/** A freighter lane: its sample and its beat (CrossDef). */
export interface TrackCross { i: number; period: number; phase: number; flip?: true }
export interface TrackBlast { i: number; lat: number; period: number; phase: number }
/** A shortcut: its first sample, the first sample past it, and its side. */
export interface TrackCut { i0: number; i1: number; side: -1 | 1 }

/** Where along the lap a racer is: the nearest sample, the distance from the line (continuous), across the lane, and
 *  how far that is from the centre line in all. */
export interface OnTrack { i: number; along: number; lat: number; d: number; }

const wrap = (i: number, n: number): number => ((i % n) + n) % n;

/** The centre line as a fine polyline: the path laid down piece by piece, `close`'s two straights sized so it ends
 *  where it began. */
/** How far a piece turns, radians (plus: left). */
function turnOf(seg: TrackDef['path'][number]): number {
  if (seg[0] === 's') return 0;
  if (seg[0] === 'w') return seg[2] * Math.PI / 180;
  return (seg[0] === 'l' ? 1 : -1) * (seg[2] * Math.PI / 180);
}

/** A piece's lift, if it has one (last in its row). */
export function liftOf(seg: TrackDef['path'][number]): Lift | undefined {
  if (seg[0] === 's' || seg[0] === 'w') return seg[3];
  return seg[4];
}

const smooth = (u: number): number => u * u * (3 - 2 * u);
const smoother = (u: number): number => u * u * u * (u * (u * 6 - 15) + 10);

type Laid = { px: number[]; pz: number[]; pw: number[]; pf: number[]; py: number[]; pr: number[]; pb: number[]; ps: number[] };

function layPath(def: TrackDef): Laid & { close: [number, number] } {
  type Out = Laid;
  const lay = (len: (k: number) => number, out?: Out): { x: number; z: number; turned: number } => {
    const widthOf = (seg: TrackDef['path'][number], was: number): number => (seg[0] === 's' ? seg[2] : seg[0] === 'w' ? was : seg[3]);
    let x = 0, z = 0, h = 0, w = widthOf(def.path[0]!, 26), turned = 0, y = 0, roll = 0;
    if (out) { out.px.push(x); out.pz.push(z); out.pw.push(w); out.pf.push(0); out.py.push(0); out.pr.push(0); out.pb.push(0); }
    def.path.forEach((seg, k) => {
      if (out) out.ps.push(out.px.length - 1);
      const want = widthOf(seg, w), from: number = w;
      const run = seg[0] === 's' ? len(k) : seg[0] === 'w' ? seg[1] : seg[1] * (seg[2] * Math.PI / 180);
      const parts = Math.max(1, Math.ceil(run / 1));
      const turn = turnOf(seg) / parts, flag = seg[0] === 'w' ? 1 : 0;
      // out of the plane (drawing only): the climb and the twist ease in and out over the piece, the bank is smoothed later
      const lift = liftOf(seg), rise = lift?.rise ?? 0, twist = (lift?.twist ?? 0) * Math.PI * 2;
      const lean = lift?.bank ?? 0, bank = (seg[0] === 'l' ? -Math.abs(lean) : seg[0] === 'r' ? Math.abs(lean) : lean) * Math.PI / 180;
      for (let j = 1; j <= parts; j++) {
        h += turn;
        x += dcos(h) * (run / parts);
        z -= dsin(h) * (run / parts);
        // the lane eases to its new width over the first 30 units of the piece
        const e = Math.min(1, (j * run / parts) / 30);
        w = from + (want - from) * e * e * (3 - 2 * e);
        if (out) {
          out.px.push(x); out.pz.push(z); out.pw.push(w); out.pf.push(flag);
          out.py.push(y + rise * smooth(j / parts)); out.pr.push(roll + twist * smoother(j / parts)); out.pb.push(bank);
        }
      }
      turned += turn * parts;
      y += rise; roll += twist;
    });
    return { x, z, turned };
  };
  const [a, b] = def.close;
  const given = (k: number): number => { const seg = def.path[k]!; return seg[0] === 's' ? seg[1] : 0; };
  // where the loop ends with the two closing straights at nothing, and the way each runs
  const end = lay((k) => (k === a || k === b ? 0 : given(k)));
  const dir = (k: number): [number, number] => {
    let h = 0;
    for (let j = 0; j < k; j++) h += turnOf(def.path[j]!);
    return [dcos(h), -dsin(h)];
  };
  const [ax, az] = dir(a), [bx, bz] = dir(b);
  // la * A + lb * B = -end
  const det = ax * bz - az * bx;
  const la = (-end.x * bz + end.z * bx) / det, lb = (-ax * end.z + az * end.x) / det;
  const out: Out = { px: [], pz: [], pw: [], pf: [], py: [], pr: [], pb: [], ps: [] };
  lay((k) => (k === a ? la : k === b ? lb : given(k)), out);
  // the last point is the first again; each piece's first point and the end
  for (const [key, list] of Object.entries(out)) if (key !== 'ps') list.pop();
  out.ps.push(out.px.length);
  return { ...out, close: [la, lb] };
}

/** How far the path turns in all (a whole circle left, 360) and how long its closing straights come out (a test holds
 *  them sane). */
export function pathCheck(def: TrackDef): { turned: number; close: [number, number] } {
  let turned = 0;
  for (const seg of def.path) turned += turnOf(seg) * 180 / Math.PI;
  return { turned: Math.round(turned * 1e6) / 1e6, close: layPath(def).close };
}

/** The track flipped left to right, for Mirror class: every bend turns the other way, and everything placed across the
 *  lane or round it stands on the other side (the start still races east, so the world is reflected in z). A fence
 *  stands on the other side at the same moments. Flipped twice it is the track again. */
export function mirrorDef(def: TrackDef): TrackDef {
  // a lift's twist rolls the other way, and a straight's bank leans the other way (a bend's leans into it either way)
  const flip = (lift: Lift | undefined, bend: boolean): [Lift] | [] => {
    if (!lift) return [];
    const out: Lift = { ...lift };
    if (lift.twist) out.twist = lift.twist === 1 ? -1 : 1;
    if (lift.bank !== undefined && !bend) out.bank = -lift.bank;
    return [out];
  };
  const path = def.path.map((seg): TrackDef['path'][number] => (seg[0] === 'l' ? ['r', seg[1], seg[2], seg[3], ...flip(seg[4], true)]
    : seg[0] === 'r' ? ['l', seg[1], seg[2], seg[3], ...flip(seg[4], true)]
    : seg[0] === 'w' ? ['w', seg[1], -seg[2], ...flip(seg[3], false)]
    : seg[0] === 's' && seg[3] ? ['s', seg[1], seg[2], ...flip(seg[3], false)] : seg));
  const out: TrackDef = {
    ...def,
    path,
    strips: def.strips.map((x) => ({ ...x, off: -x.off })),
    rocks: def.rocks.map((x) => ({ ...x, off: -x.off })),
  };
  if (def.props) out.props = def.props.map((x) => ({ ...x, z: -x.z, rot: -x.rot }));
  if (def.fences) out.fences = def.fences.map(({ flip, ...x }) => (flip ? x : { ...x, flip: true }));
  if (def.cuts) out.cuts = def.cuts.map((x) => (x.side ? { ...x, side: x.side === 1 ? -1 : 1 } : x));
  if (def.crossers) out.crossers = def.crossers.map(({ flip, ...x }) => (flip ? x : { ...x, flip: true }));
  if (def.blasts) out.blasts = def.blasts.map((x) => ({ ...x, off: -x.off }));
  if (def.pillars) out.pillars = def.pillars.map((x) => ({ ...x, off: -x.off }));
  if (def.movers) out.movers = def.movers.map((x) => ({ ...x, off: -x.off, ...(x.amp !== undefined ? { amp: -x.amp } : {}) }));
  if (def.flares) out.flares = def.flares.map((x) => ({ ...x, dir: x.dir === 1 ? -1 : 1 }));
  if (def.dress) out.dress = def.dress.map((x) => ({ ...x, off: -x.off, ...(x.turn !== undefined ? { turn: -x.turn } : {}) }));
  return out;
}

export function buildTrack(def: TrackDef): Track {
  const { px: qx, pz: qz, pw: qw, pf, py: qy, pr: qr, pb: qb, ps } = layPath(def);
  // the polyline with its running length, closed
  const px = qx.slice(), pz = qz.slice(), pw = qw.slice(), pl: number[] = [0];
  for (let i = 1; i < px.length; i++) pl.push(pl[i - 1]! + Math.sqrt((px[i]! - px[i - 1]!) ** 2 + (pz[i]! - pz[i - 1]!) ** 2));
  const total = pl[pl.length - 1]! + Math.sqrt((px[0]! - px[px.length - 1]!) ** 2 + (pz[0]! - pz[pz.length - 1]!) ** 2);
  px.push(px[0]!); pz.push(pz[0]!); pw.push(pw[0]!); pl.push(total);
  // the ribbon along it: a climb that doesn't come back down by the line is spread thin round the lap; the closing step
  // belongs to the last piece (its twist done, its bank held)
  const rose = def.path.reduce((a, seg) => a + (liftOf(seg)?.rise ?? 0), 0);
  const py = qy.map((v, k) => v - rose * (pl[k]! / total)), pr = qr.slice(), pb = qb.slice();
  py.push(0); pr.push(def.path.reduce((a, seg) => a + (liftOf(seg)?.twist ?? 0) * Math.PI * 2, 0)); pb.push(pb[pb.length - 1] ?? 0);
  // laid out again every STEP units, from the start line
  const n = Math.max(16, Math.round(total / STEP)), step = total / n;
  const x = new Float64Array(n), z = new Float64Array(n), half = new Float64Array(n), warp = new Uint8Array(n);
  const y = new Float64Array(n), roll = new Float64Array(n), lean = new Float64Array(n);
  const shift = Math.round(def.lineAt / step) * step;
  let q = 0;
  for (let i = 0; i < n; i++) {
    let s = i * step + shift;
    if (s >= total) { s -= total; if (s < pl[q]!) q = 0; }
    while (q < pl.length - 2 && pl[q + 1]! < s) q++;
    const span = Math.max(1e-9, pl[q + 1]! - pl[q]!), f = (s - pl[q]!) / span;
    x[i] = px[q]! + (px[q + 1]! - px[q]!) * f;
    z[i] = pz[q]! + (pz[q + 1]! - pz[q]!) * f;
    half[i] = (pw[q]! + (pw[q + 1]! - pw[q]!) * f) / 2;
    y[i] = py[q]! + (py[q + 1]! - py[q]!) * f;
    roll[i] = pr[q]! + (pr[q + 1]! - pr[q]!) * f;
    // the step from point q to q + 1 belongs to the piece that laid q + 1 (the last step closes the loop: lane)
    warp[i] = q + 1 < pf.length ? pf[q + 1]! : 0;
    lean[i] = pb[q + 1]!;
  }
  // the bank eases from piece to piece: a box smoothing twice round the loop, about 30 units each way
  for (let pass = 0, r = Math.round(14 / step); pass < 2; pass++) {
    const was = lean.slice();
    for (let i = 0; i < n; i++) { let sum = 0; for (let k = -r; k <= r; k++) sum += was[wrap(i + k, n)]!; lean[i] = sum / (2 * r + 1); }
  }
  let flat = true;
  for (let i = 0; i < n; i++) { roll[i] = roll[i]! + lean[i]!; if (y[i] !== 0 || roll[i] !== 0) flat = false; }
  const tx = new Float64Array(n), tz = new Float64Array(n), bend = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = wrap(i - 1, n), b = wrap(i + 1, n);
    const dx = x[b]! - x[a]!, dz = z[b]! - z[a]!, l = Math.max(1e-9, Math.sqrt(dx * dx + dz * dz));
    tx[i] = dx / l; tz[i] = dz / l;
  }
  // bend from the tangent's turn over a few samples (cross product: plus when it turns right, which is +Z of +X)
  for (let i = 0; i < n; i++) {
    const a = wrap(i - 2, n), b = wrap(i + 2, n);
    const cross = tx[a]! * tz[b]! - tz[a]! * tx[b]!;
    // through a warp there is nothing to turn: the gate does it
    bend[i] = warp[a] || warp[i] || warp[b] ? 0 : cross / (4 * step);
  }
  // a freighter crossing: the lane opens out to a junction there, so there is room to pass behind one
  const crossers = (def.crossers ?? []).map((c): TrackCross => ({ i: Math.round(c.at * n) % n, period: c.period, phase: c.phase, ...(c.flip ? { flip: true } : {}) }));
  for (const c of crossers) {
    const reach = Math.round((FREIGHT.flat + FREIGHT.flare) / step);
    for (let k = -reach; k <= reach; k++) {
      const j = wrap(c.i + k, n), u = Math.max(0, Math.min(1, (Math.abs(k) * step - FREIGHT.flat) / FREIGHT.flare));
      const s = 1 - u * u * (3 - 2 * u);
      half[j] = Math.max(half[j]!, half[j]! + (FREIGHT.wide - half[j]!) * s);
    }
  }
  // the racing line: toward the inside of what is coming (the bend over the next stretch), smoothed twice
  const line = new Float64Array(n);
  const ahead = Math.round(50 / step), behind = Math.round(14 / step);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let k = -behind; k <= ahead; k++) sum += bend[wrap(i + k, n)]!;
    const avg = sum / (ahead + behind + 1);
    line[i] = Math.max(-1, Math.min(1, avg * 60)) * Math.max(0, half[i]! - 5) * 0.75;
  }
  for (let pass = 0; pass < 2; pass++) {
    const was = line.slice(), r = Math.round(12 / step);
    for (let i = 0; i < n; i++) { let sum = 0; for (let k = -r; k <= r; k++) sum += was[wrap(i + k, n)]!; line[i] = sum / (2 * r + 1); }
  }
  for (let i = 0; i < n; i++) if (warp[i]) line[i] = 0;
  const warps: TrackWarp[] = [];
  for (let i = 0; i < n; i++) if (warp[i] && !warp[wrap(i - 1, n)]) { let j = i; while (warp[wrap(j, n)]) j++; warps.push({ i0: i, i1: wrap(j, n) }); }
  const fences = (def.fences ?? []).map((f): TrackFence => ({ i: Math.round(f.at * n) % n, period: f.period, phase: f.phase, ...(f.flip ? { flip: true } : {}), ...(f.door ? { door: true } : {}) }));
  // the shortcuts: from a piece's ends, where the samples start at the line
  const open = new Int8Array(n);
  const sampleAt = (d: number): number => wrap(Math.round((d - shift) / step), n);
  const cuts = (def.cuts ?? []).map((c): TrackCut => {
    const seg = def.path[c.piece]!, side = c.side ?? (seg[0] === 'l' ? -1 : 1);
    const i0 = sampleAt(pl[ps[c.piece]!]! - (c.lead ?? 30)), i1 = sampleAt(pl[ps[c.piece + 1]!]! + (c.tail ?? 30));
    for (let i = i0; i !== i1; i = wrap(i + 1, n)) open[i] = side;
    return { i0, i1, side };
  });
  // inside a wreck: from a piece's start to another's end, as the shortcuts
  const hall = new Uint8Array(n);
  if (def.hall) {
    const h = def.hall, i0 = sampleAt(pl[ps[h.from]!]! - (h.lead ?? 0)), i1 = sampleAt(pl[ps[h.to + 1]!]! + (h.tail ?? 0));
    for (let i = i0; i !== i1; i = wrap(i + 1, n)) hall[i] = 1;
  }
  if (def.bore) {
    const b = def.bore, i0 = sampleAt(pl[ps[b.from]!]! - (b.lead ?? 0)), i1 = sampleAt(pl[ps[b.to + 1]!]! + (b.tail ?? 0));
    const h0 = sampleAt(pl[ps[b.hollow[0]]!]!), h1 = sampleAt(pl[ps[b.hollow[1] + 1]!]!);
    for (let i = i0; i !== i1; i = wrap(i + 1, n)) hall[i] = 2;
    for (let i = h0; i !== h1; i = wrap(i + 1, n)) hall[i] = 3;
  }
  // round a black hole: the bend's inside stands open; the hole sits at its centre
  const well = new Int8Array(n);
  let hole: Track['hole'] = null;
  if (def.well) {
    const seg = def.path[def.well.piece]!, side = seg[0] === 'l' ? -1 : 1, R = seg[1] as number;
    const a0 = pl[ps[def.well.piece]!]!, a1 = pl[ps[def.well.piece + 1]!]!, i0 = sampleAt(a0), i1 = sampleAt(a1);
    for (let i = i0; i !== i1; i = wrap(i + 1, n)) { well[i] = side; open[i] = side; }
    const m = sampleAt((a0 + a1) / 2);
    // toward +lat (the right) is (-tz, tx)
    hole = { x: x[m]! - tz[m]! * side * R, z: z[m]! + tx[m]! * side * R, r: R };
  }
  let threshold: Track['threshold'] = null;
  if (def.threshold) {
    const p = def.threshold.piece, R = def.path[p]![1] as number, i0 = sampleAt(pl[ps[p]!]!), i1 = sampleAt(pl[ps[p + 1]!]!);
    threshold = { i0, i1, x: (x[i0]! + x[i1]!) / 2, z: (z[i0]! + z[i1]!) / 2, r: R };
  }
  const gas = new Uint8Array(n);
  for (const g of def.gas ?? []) { const i0 = Math.round(g.at * n) % n; for (let k = 0; k < Math.round(g.len / step); k++) gas[wrap(i0 + k, n)] = 1; }
  const blasts = (def.blasts ?? []).map((b): TrackBlast => ({ i: Math.round(b.at * n) % n, lat: b.off, period: b.period, phase: b.phase }));
  const icy = new Uint8Array(n);
  for (const p of def.ice ?? []) { const i0 = Math.round(p.at * n) % n; for (let k = 0; k < Math.round(p.len / step); k++) icy[wrap(i0 + k, n)] = 1; }
  const track: Track = { def, n, len: total, x, z, tx, tz, half, bend, line, rings: [], strips: [], rocks: [], crates: [], warp, warps, fences, cuts, crossers, blasts, icy, hall, gas, pillars: [], movers: [], flares: [], well, hole, threshold, open, grid: [], y, roll, flat };
  // the rings, evenly round the lap; one that would fall in a warp stands just past its exit gate instead
  track.rings = Array.from({ length: RACE.rings }, (_, r) => {
    const i = Math.round((r / RACE.rings) * n) % n;
    const w = warp[i] ? warps.find((x) => (i - x.i0 + n) % n < (x.i1 - x.i0 + n) % n) : undefined;
    return w ? wrap(w.i1 + 3, n) : i;
  });
  track.strips = def.strips.map((s) => {
    const i0 = Math.round(s.at * n) % n;
    return { i0, i1: wrap(i0 + Math.round(s.len / step), n), off: s.off * (half[i0]! - s.w / 2), w: s.w };
  });
  track.rocks = def.rocks.map((r) => {
    const i = Math.round(r.at * n) % n;
    const at = place(track, i, r.off);
    return { x: at.x, z: at.z, r: r.r };
  });
  track.pillars = (def.pillars ?? []).map((r) => {
    const i = Math.round(r.at * n) % n, at = place(track, i, r.off);
    return { x: at.x, z: at.z, r: r.r, i, lat: r.off };
  });
  track.movers = (def.movers ?? []).map((m) => ({ i: Math.round(m.at * n) % n, kind: m.kind, r: m.r, period: m.period, phase: m.phase, off: m.off, amp: m.amp ?? 0, ...(m.look ? { look: m.look } : {}) }));
  track.flares = (def.flares ?? []).map((f) => {
    const i0 = Math.round(f.at * n) % n;
    return { i0, i1: wrap(i0 + Math.round(f.len / step), n), period: f.period, phase: f.phase, dir: f.dir };
  });
  for (const at of def.crates) {
    const i = Math.round(at * n) % n, h = half[i]!;
    for (const k of [-0.64, -0.32, 0, 0.32, 0.64]) { const p = place(track, i, k * h); track.crates.push({ x: p.x, z: p.z, i, lat: k * h }); }
  }
  for (let k2 = 0; k2 < RACE.seats; k2++) {
    const row = Math.floor(k2 / 2), back = RACE.gridBack + row * RACE.gridRow + (k2 % 2) * (RACE.gridRow / 2);
    const i = wrap(-Math.round(back / step), n);
    const at = place(track, i, (k2 % 2 ? 1 : -1) * RACE.gridSide);
    track.grid.push({ x: at.x, z: at.z, heading: headingAt(track, i) });
  }
  return track;
}

/** The warp sample i is in, if any. */
export function warpAt(t: Track, i: number): TrackWarp | undefined {
  if (!t.warp[wrap(i, t.n)]) return undefined;
  return t.warps.find((w) => (wrap(i, t.n) - w.i0 + t.n) % t.n < (w.i1 - w.i0 + t.n) % t.n);
}

/** Which half of the lane a fence blocks at race clock `clock` (-1 left, 1 right) and seconds until it changes. */
export function fenceSide(f: TrackFence, clock: number): { side: number; left: number } {
  const u = (clock + f.phase) / f.period, k = Math.floor(u);
  return { side: (k % 2 === 0 ? -1 : 1) * (f.flip ? -1 : 1), left: (k + 1 - u) * f.period };
}

/** Where a lane's freighter is at race clock `clock`: how far across the lane its middle is (right +), the way it flies
 *  (1 toward the right), whether it is crossing now, and the seconds until the next one sets off. Half the lane's width
 *  `half` where it crosses. Between crossings it waits out past the edge the next one comes in by. */
export function freighterAt(c: TrackCross, half: number, clock: number): { lat: number; dir: 1 | -1; moving: boolean; next: number } {
  const span = half + FREIGHT.reach, dur = (span * 2) / FREIGHT.speed;
  const v = clock + c.phase, k = Math.floor(v / c.period), u = v - k * c.period;
  const dir: 1 | -1 = (k % 2 === 0) !== !!c.flip ? 1 : -1;
  if (u < dur) return { lat: dir * (-span + FREIGHT.speed * u), dir, moving: true, next: c.period - u };
  // waiting past the edge this one went out by, where the next sets off back the other way
  return { lat: dir * span, dir: dir === 1 ? -1 : 1, moving: false, next: c.period - u };
}

/** What flare f is doing at race clock `clock`: 'warn' then 'blow' once a period, else 'calm'; `k` is how far through
 *  that (0 to 1). */
export function flareAt(f: TrackFlare, clock: number): { now: 'calm' | 'warn' | 'blow'; k: number } {
  const u = (clock + f.phase) / f.period, s = (u - Math.floor(u)) * f.period;
  if (s < FLARE.warn) return { now: 'warn', k: s / FLARE.warn };
  if (s < FLARE.warn + FLARE.blow) return { now: 'blow', k: (s - FLARE.warn) / FLARE.blow };
  return { now: 'calm', k: (s - FLARE.warn - FLARE.blow) / (f.period - FLARE.warn - FLARE.blow) };
}

/** Whether sample i is in the stretch from i0 to i1 (round the start if it must). */
export function within(i: number, i0: number, i1: number): boolean {
  return i0 <= i1 ? i >= i0 && i <= i1 : i >= i0 || i <= i1;
}

/** Where mover m is across the lane (its lat) at race clock `clock`, on lane `half` wide there. */
export function moverAt(m: TrackMover, half: number, clock: number): number {
  const u = (clock + m.phase) / m.period, f = u - Math.floor(u);
  if (m.kind === 'sway') return m.off + m.amp * dsin(f * Math.PI * 2);
  const span = half + MOVER.edge;
  return (m.off < 0 ? -1 : 1) * (-span + 2 * span * f);
}

/** Seconds until blast charge b next goes off, at race clock `clock`. */
export function blastIn(b: TrackBlast, clock: number): number {
  const u = (clock + b.phase) % b.period;
  return b.period - (u < 0 ? u + b.period : u);
}

/** Whether blast charge b went off after the clock read `was` and by the time it read `clock` (the two clocks the step
 *  ran between, not `clock` less a step: added up, a step's sum is not always the last clock to the bit). */
export function blastNow(b: TrackBlast, was: number, clock: number): boolean {
  return Math.floor((clock + b.phase) / b.period) > Math.floor((was + b.phase) / b.period);
}

/** When a freighter on crossing c is over the place `x` across the lane (within `clear` of its middle): its next two
 *  passes that haven't ended by `clock`, as [in, out] seconds from now. */
export function freighterOver(c: TrackCross, half: number, x: number, clock: number, clear: number): [number, number][] {
  const span = half + FREIGHT.reach, dur = (span * 2) / FREIGHT.speed, out: [number, number][] = [];
  for (let k = Math.floor((clock + c.phase) / c.period); out.length < 2; k++) {
    const t0 = k * c.period - c.phase, dir = (k % 2 === 0) !== !!c.flip ? 1 : -1, y = dir * x;
    const tin = t0 + Math.max(0, (y - clear + span) / FREIGHT.speed), tout = t0 + Math.min(dur, (y + clear + span) / FREIGHT.speed);
    if (tout > clock && tout > tin) out.push([tin - clock, tout - clock]);
    else if (t0 > clock + 60) break;
  }
  return out;
}

/** A point `off` units across the lane (right +) at sample i. */
export function place(t: Track, i: number, off: number): { x: number; z: number } {
  const j = wrap(i, t.n);
  return { x: t.x[j]! - t.tz[j]! * off, z: t.z[j]! + t.tx[j]! * off };
}

/** The race's heading along the line at sample i. */
export function headingAt(t: Track, i: number): number {
  const j = wrap(i, t.n);
  return datan2(-t.tz[j]!, t.tx[j]!);
}

/** The nearest point of the line to (x, z), searched near the sample `hint` (a racer moves a unit a step), or round the
 *  whole loop when that finds nothing close (a tow, a warp). */
export function nearest(t: Track, x: number, z: number, hint: number, reach = 30): OnTrack {
  let best = -1, bd = Infinity;
  const look = (i: number): void => {
    const j = wrap(i, t.n), dx = x - t.x[j]!, dz = z - t.z[j]!, d = dx * dx + dz * dz;
    if (d < bd) { bd = d; best = j; }
  };
  for (let k = -reach; k <= reach; k++) look(hint + k);
  if (reach >= t.n || (reach > 4 && bd > (t.half[best]! + RACE.towAt + 20) ** 2)) for (let i = 0; i < t.n; i++) look(i);
  // onto the segment either side of the nearest sample, for a smooth distance along
  const i = best, step = t.len / t.n;
  const dx = x - t.x[i]!, dz = z - t.z[i]!;
  const fwd = dx * t.tx[i]! + dz * t.tz[i]!;
  const lat = -dx * t.tz[i]! + dz * t.tx[i]!;
  const f = Math.max(-step, Math.min(step, fwd));
  let along = i * step + f;
  if (along < 0) along += t.len;
  if (along >= t.len) along -= t.len;
  return { i, along, lat, d: Math.sqrt(dx * dx + dz * dz) };
}

/** Signed distance from `a` to `b` along the loop, the short way (a racer's step, a gap between two racers). */
export function gap(t: Track, a: number, b: number): number {
  let d = b - a;
  if (d > t.len / 2) d -= t.len;
  else if (d < -t.len / 2) d += t.len;
  return d;
}

/** The sample `ahead` units along from sample i. */
export function aheadOf(t: Track, i: number, ahead: number): number {
  return wrap(i + Math.round(ahead / (t.len / t.n)), t.n);
}
