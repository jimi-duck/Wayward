import { duelShip } from '../../content/duel';
import { ITEM, ITEM_IDS, ITEMS, RACE, type ItemId } from '../../content/race';
import { dhypot } from '../../core/dmath';
import type { Rng } from '../rng';
import type { RaceControls } from './drive';
import { gap, nearest, place, warpAt, type Track } from './track';
import type { RaceEvent, RaceState, Racer } from './world';

// ── crates and the ten items ───────────────────────────────────────────────
// Rows of crates across the lane (docs/RACE.md "Items"). Fly through one with empty hands and, after a short roll, an
// item is yours: what you get leans on how far you are behind the leader in seconds, so a close second gets nothing
// special, the back gets real chances and the leader never a catch-up item. Every attack can be answered: a shield or a
// held mine stops a seeker, a line or a drift gets you past smoke and webs. Nothing kills: a hit spins a ship out for a
// moment. Plain data on the race's state, stepped with its one Rng, so an online race plays it the same on both ends.

/** A mine on the lane, a web thrown ahead, a cloud of smoke: where, how long it has lain, who left it. */
export interface Hazard { x: number; z: number; t: number; by: number }
/** A seeker flying the lane after the ship one place ahead of whoever fired it. */
export interface Seeker { x: number; z: number; along: number; lat: number; t: number; by: number; to: number }
/** A bolt: a straight shot, bouncing off the rails; `i` the lane sample it is over, `bounces` the rails met so far. */
export interface Bolt { x: number; z: number; vx: number; vz: number; i: number; t: number; by: number; bounces: number }

/** The items' share of the race's state. */
export interface ItemState {
  /** Seconds until each crate is back (0: there). */
  crates: number[];
  mines: Hazard[];
  webs: Hazard[];
  smokes: Hazard[];
  seekers: Seeker[];
  bolts: Bolt[];
}

export const newItemState = (t: Track): ItemState => ({ crates: t.crates.map(() => 0), mines: [], webs: [], smokes: [], seekers: [], bolts: [] });

/** What `items` needs from the race. */
export interface ItemHost {
  readonly state: RaceState;
  readonly track: Track;
  readonly events: RaceEvent[];
  /** Moves a racer along the lap through its rings, as flying there would (the lane skip). */
  carry(i: number, r: Racer, toI: number, lat: number): void;
}

/**
 * The odds of each item for a racer `behind` seconds back from the leader, in this place of `of`: from `ITEMS[...].near`
 * level with the leader, through `.mid`, to `.far` at `ITEM.odds.far` seconds back. The leader gets no catch-up item, and
 * an item kept for the last places goes to them only.
 */
export function itemOdds(behind: number, place: number, of: number): Array<[ItemId, number]> {
  const k = Math.max(0, Math.min(1, behind / ITEM.odds.far));
  return ITEM_IDS.map((id) => {
    const d = ITEMS[id];
    return [id, k < 0.5 ? d.near + (d.mid - d.near) * k * 2 : d.mid + (d.far - d.mid) * (k - 0.5) * 2] as [ItemId, number];
  }).filter(([id, w]) => w > 0 && !(place === 1 && ITEMS[id].catchUp) && !(ITEMS[id].last && place <= of - ITEMS[id].last!));
}

/** Seconds behind the leader: the distance round the race between them, at about a ship's pace in this class. */
export function behindLeader(st: RaceState, r: Racer): number {
  let lead = r.dist;
  for (const q of st.racers) if (q) lead = Math.max(lead, q.dist);
  return (lead - r.dist) / (ITEM.odds.pace * st.speed);
}

function roll(rng: Rng, behind: number, place: number, of: number): ItemId {
  const odds = itemOdds(behind, place, of);
  let sum = 0;
  for (const [, w] of odds) sum += w;
  let x = rng.next() * sum;
  for (const [id, w] of odds) { x -= w; if (x < 0) return id; }
  return odds[odds.length - 1]![0];
}

/** The racer one place ahead, still racing (null for the leader). */
export function ahead(st: RaceState, r: Racer): number {
  for (let k = r.place - 2; k >= 0; k--) {
    const seat = st.order[k]!, q = st.racers[seat];
    if (q && q.finish < 0) return seat;
  }
  return -1;
}

/** A hit (an item, or a Sentinel fence, a freighter or a blast charge: `by` -1): spun out, unless a shield takes it. */
export function hit(h: ItemHost, p: number, by: number, item: ItemId | 'fence' | 'door' | 'freighter' | 'blast', x: number, z: number): void {
  const r = h.state.racers[p];
  // under tow, home, just back from a spin-out (RACE.safe) or in Overdrive: nothing lands
  if (!r || r.tow > 0 || r.finish >= 0 || r.safe > 0 || r.over > 0) return;
  if (r.shield > 0) { r.shield = 0; h.events.push({ type: 'blocked', p, x, z }); return; }
  if (item === 'web') { r.slow = Math.max(r.slow, ITEM.web.slow); r.drift = 0; r.charge = 0; r.boosting = false; }
  else { r.spin = Math.max(r.spin, ITEM.hit.spin); r.safe = r.spin + RACE.safe; r.push = 0; r.tether = 0; }
  h.events.push({ type: 'hit', p, by, item, x, z });
}

/** One step of the items: crates, a racer's use, the things on the lane. Before the drive, so a used boost counts this step. */
export function items(h: ItemHost, ctl: ReadonlyArray<RaceControls | null>, rng: Rng, dt: number): void {
  const st = h.state, t = h.track, it = st.items, n = st.racers.filter(Boolean).length;
  for (let k = 0; k < it.crates.length; k++) it.crates[k] = Math.max(0, it.crates[k]! - dt);
  st.racers.forEach((r, i) => {
    if (!r) return;
    r.shield = Math.max(0, r.shield - dt);
    // Overdrive: flat out while it lasts
    if (r.over > 0) { r.over = Math.max(0, r.over - dt); if (r.over > 0) { r.push = Math.max(r.push, 0.1); r.pushK = Math.max(r.pushK, ITEM.overdrive.k); } }
    if (r.roll > 0) { r.roll = Math.max(0, r.roll - dt); if (r.roll === 0) h.events.push({ type: 'item', p: i, item: r.item as ItemId }); }
    if (r.item && r.roll === 0) r.itemT += dt;
    // a crate flown through
    if (!st.trial && r.tow === 0 && r.finish < 0) {
      const rad = duelShip(r.ship).r + ITEM.crate.r;
      t.crates.forEach((c, k) => {
        if (it.crates[k]! > 0 || Math.abs(r.i - c.i) > 12 && Math.abs(r.i - c.i) < t.n - 12) return;
        if (dhypot(r.s.x - c.x, r.s.z - c.z) > rad) return;
        it.crates[k] = ITEM.crate.back;
        h.events.push({ type: 'crate', p: i, x: c.x, z: c.z });
        if (!r.item) {
          r.item = roll(rng, behindLeader(st, r), r.place, n); r.roll = ITEM.crate.roll; r.itemT = 0;
          // a boost cell comes in threes for the back half of the field
          r.uses = r.item === 'cell' && r.place > n / 2 ? ITEM.cell.back : 1;
        }
      });
    }
    // used: on the press, once the roll is done
    const c = ctl[i];
    const press = !!c?.item && !r.itemHeld;
    r.itemHeld = !!c?.item;
    if (press && r.item && r.roll === 0 && r.tow === 0 && r.spin === 0 && st.phase === 'race') use(h, i, r, !!c?.back);
    // the tow line reels its racer up behind the ship ahead, then lets go with a little more
    if (r.tether > 0) {
      const q = st.racers[r.tetherTo];
      r.tether = Math.max(0, r.tether - dt);
      const close = q ? gap(t, r.along, q.along) : 0;
      if (!q || q.finish >= 0 || q.tow > 0 || close < ITEM.tether.near || r.tether === 0) {
        r.tether = 0;
        r.push = Math.max(r.push, ITEM.tether.after); r.pushK = Math.max(r.push > ITEM.tether.after ? r.pushK : 1, ITEM.cell.k);
      } else { r.push = Math.max(r.push, 0.1); r.pushK = ITEM.tether.k; }
    }
  });
  // smoke: a slide for anyone inside
  for (const s of it.smokes) s.t += dt;
  it.smokes = it.smokes.filter((s) => s.t < ITEM.smoke.life);
  st.racers.forEach((r) => {
    if (!r || r.tow > 0 || r.over > 0) return;
    for (const s of it.smokes) if (dhypot(r.s.x - s.x, r.s.z - s.z) < ITEM.smoke.r) { r.murk = 0.3; break; }
  });
  // mines and webs: one touch and they're gone
  const touch = (list: Hazard[], kind: ItemId, r0: number, life: number, arm: number): Hazard[] => list.filter((m) => {
    m.t += dt;
    if (m.t >= life) return false;
    for (let p = 0; p < st.racers.length; p++) {
      const r = st.racers[p];
      if (!r || r.tow > 0 || r.finish >= 0 || (p === m.by && m.t < arm)) continue;
      if (dhypot(r.s.x - m.x, r.s.z - m.z) < r0 + duelShip(r.ship).r) { hit(h, p, m.by, kind, m.x, m.z); return false; }
    }
    return true;
  });
  it.mines = touch(it.mines, 'mine', ITEM.mine.r, ITEM.mine.life, ITEM.mine.arm);
  it.webs = touch(it.webs, 'web', ITEM.web.r, ITEM.web.life, ITEM.web.arm);
  // seekers fly the lane, closing across it on their target
  const per = t.len / t.n;
  it.seekers = it.seekers.filter((s) => {
    s.t += dt;
    const q = s.to >= 0 ? st.racers[s.to] : null;
    if (s.t >= ITEM.seeker.life || (q && (q.finish >= 0 || q.tow > 0))) { h.events.push({ type: 'fizzle', x: s.x, z: s.z }); return false; }
    s.along = (s.along + ITEM.seeker.speed * dt) % t.len;
    const w = warpAt(t, Math.floor(s.along / per));
    if (w) s.along = w.i1 * per;
    if (q) {
      const left = gap(t, s.along, q.along);
      s.lat += (q.lat - s.lat) * Math.min(1, dt * (left < 30 ? 9 : 2.5));
      // a mine held ready rides behind its ship and takes the seeker for it
      if (q.item === 'mine' && q.roll === 0 && left < ITEM.seeker.reach + ITEM.mine.guard) {
        q.item = ''; q.uses = 0; q.itemT = 0;
        h.events.push({ type: 'guard', p: s.to, x: s.x, z: s.z });
        return false;
      }
      if (left < ITEM.seeker.reach) { hit(h, s.to, s.by, 'seeker', q.s.x, q.s.z); return false; }
    }
    const i = Math.floor(s.along / per) % t.n, p = place(t, i, s.lat);
    s.x = p.x; s.z = p.z;
    return true;
  });
  // bolts fly straight, off the rails twice, and spin out the first ship they meet
  it.bolts = it.bolts.filter((b) => {
    b.t += dt;
    if (b.t >= ITEM.bolt.life) { h.events.push({ type: 'fizzle', x: b.x, z: b.z }); return false; }
    b.x += b.vx * dt; b.z += b.vz * dt;
    const on = nearest(t, b.x, b.z, b.i, 6);
    b.i = on.i;
    if (t.warp[on.i]) { h.events.push({ type: 'fizzle', x: b.x, z: b.z }); return false; }
    const edge = t.half[on.i]! - ITEM.bolt.r * 0.5;
    if (Math.abs(on.lat) > edge) {
      if (b.bounces >= ITEM.bolt.bounces) { h.events.push({ type: 'fizzle', x: b.x, z: b.z }); return false; }
      // the lane's sideways way here, out toward the rail it met
      const p0 = place(t, on.i, 0), p1 = place(t, on.i, 1), side = on.lat > 0 ? 1 : -1;
      let nx = p1.x - p0.x, nz = p1.z - p0.z;
      const nl = dhypot(nx, nz) || 1;
      nx = (nx / nl) * side; nz = (nz / nl) * side;
      const into = b.vx * nx + b.vz * nz;
      if (into > 0) { b.vx -= 2 * into * nx; b.vz -= 2 * into * nz; b.bounces++; h.events.push({ type: 'bounce', x: b.x, z: b.z }); }
      const over = Math.abs(on.lat) - edge;
      b.x -= nx * over; b.z -= nz * over;
    }
    for (let p = 0; p < st.racers.length; p++) {
      const r = st.racers[p];
      if (!r || r.tow > 0 || r.finish >= 0 || (p === b.by && b.t < ITEM.bolt.arm)) continue;
      if (dhypot(r.s.x - b.x, r.s.z - b.z) < ITEM.bolt.r + duelShip(r.ship).r) { hit(h, p, b.by, 'bolt', b.x, b.z); return false; }
    }
    return true;
  });
}

/** Use the item in hand (`back`: held back, so a web or a bolt goes behind). A boost cell in threes stays in hand. */
function use(h: ItemHost, i: number, r: Racer, back: boolean): void {
  const st = h.state, t = h.track, it = st.items, item = r.item as ItemId;
  r.uses = Math.max(0, r.uses - 1);
  if (r.uses === 0) r.item = '';
  r.itemT = 0;
  const hx = Math.cos(r.s.heading), hz = -Math.sin(r.s.heading), rad = duelShip(r.ship).r;
  h.events.push({ type: 'use', p: i, item, x: r.s.x, z: r.s.z });
  switch (item) {
    case 'cell':
      r.push = Math.max(r.push, ITEM.cell.t); r.pushK = Math.max(r.pushK, ITEM.cell.k);
      break;
    case 'mine':
      it.mines.push({ x: r.s.x - hx * (rad + ITEM.mine.behind), z: r.s.z - hz * (rad + ITEM.mine.behind), t: 0, by: i });
      if (it.mines.length > ITEM.mine.max) it.mines.shift();
      break;
    case 'shield':
      r.shield = ITEM.shield.t;
      break;
    case 'seeker': {
      // the cup rival's go for the pilot it hunts, when that pilot is anywhere ahead
      const prey = st.rival === i && st.hunt >= 0 ? st.racers[st.hunt] : null;
      const to = prey && prey.finish < 0 && prey.place < r.place ? st.hunt : ahead(st, r);
      it.seekers.push({ x: r.s.x, z: r.s.z, along: r.along, lat: r.lat, t: 0, by: i, to });
      // its mark is told at once, so it can answer (a shield, a held mine)
      if (to >= 0) h.events.push({ type: 'lock', p: to, by: i });
      break;
    }
    case 'web': {
      // held back: dropped behind, as a mine is
      if (back) { it.webs.push({ x: r.s.x - hx * (rad + ITEM.mine.behind + 2), z: r.s.z - hz * (rad + ITEM.mine.behind + 2), t: 0, by: i }); break; }
      // thrown ahead along the lane, landing on the line the thrower is on
      const per = t.len / t.n, ahead = (r.i + Math.round(ITEM.web.ahead / per)) % t.n, w = warpAt(t, ahead);
      const j = w ? (w.i1 + 4) % t.n : ahead, p = place(t, j, r.lat * 0.6);
      it.webs.push({ x: p.x, z: p.z, t: 0, by: i });
      break;
    }
    case 'smoke':
      for (let k = 0; k < 3; k++) it.smokes.push({ x: r.s.x - hx * (rad + 3 + k * 5), z: r.s.z - hz * (rad + 3 + k * 5), t: -k * 0.15, by: i });
      break;
    case 'tether': {
      const to = ahead(st, r);
      const q = to >= 0 ? st.racers[to] : null;
      if (q && gap(t, r.along, q.along) < ITEM.tether.range) { r.tether = ITEM.tether.t; r.tetherTo = to; }
      else { r.push = Math.max(r.push, ITEM.cell.t * 0.6); r.pushK = Math.max(r.pushK, ITEM.cell.k); }
      break;
    }
    case 'skip': {
      const per = t.len / t.n, x0 = r.s.x, z0 = r.s.z;
      const j = (r.i + Math.round(ITEM.skip.ahead / per)) % t.n;
      h.carry(i, r, j, r.lat * 0.5);
      h.events.push({ type: 'skip', p: i, x0, z0, x1: r.s.x, z1: r.s.z });
      break;
    }
    case 'bolt': {
      // off the nose, straight along the heading (or off the tail, held back)
      const dir = back ? -1 : 1;
      it.bolts.push({ x: r.s.x + hx * (rad + 0.8) * dir, z: r.s.z + hz * (rad + 0.8) * dir, vx: hx * ITEM.bolt.speed * dir, vz: hz * ITEM.bolt.speed * dir, i: r.i, t: 0, by: i, bounces: 0 });
      break;
    }
    case 'overdrive':
      r.over = ITEM.overdrive.t;
      r.push = Math.max(r.push, ITEM.overdrive.t); r.pushK = Math.max(r.pushK, ITEM.overdrive.k);
      r.slow = 0; r.murk = 0;
      break;
  }
}
