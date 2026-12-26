import { duelShip } from '../../content/duel';
import { ITEM, ITEM_IDS, ITEMS, RACE, type ItemId } from '../../content/race';
import { dhypot } from '../../core/dmath';
import type { Rng } from '../rng';
import type { RaceControls } from './drive';
import { gap, place, warpAt, type Track } from './track';
import type { RaceEvent, RaceState, Racer } from './world';

// ── crates and the eight items ─────────────────────────────────────────────
// Rows of crates across the lane (docs/RACE.md "Items"). Fly through one with empty hands and, after a short roll, an
// item is yours: what you get leans on your place, so the front gets ways to defend and the back ways to catch up.
// Nothing kills: a hit spins a ship out for a moment; a shield takes one hit for you. Plain data on the race's state,
// stepped with its one Rng, so an online race plays it the same on both ends.

/** A mine on the lane, a web thrown ahead, a cloud of smoke: where, how long it has lain, who left it. */
export interface Hazard { x: number; z: number; t: number; by: number }
/** A seeker flying the lane after the ship one place ahead of whoever fired it. */
export interface Seeker { x: number; z: number; along: number; lat: number; t: number; by: number; to: number }

/** The items' share of the race's state. */
export interface ItemState {
  /** Seconds until each crate is back (0: there). */
  crates: number[];
  mines: Hazard[];
  webs: Hazard[];
  smokes: Hazard[];
  seekers: Seeker[];
}

export const newItemState = (t: Track): ItemState => ({ crates: t.crates.map(() => 0), mines: [], webs: [], smokes: [], seekers: [] });

/** What `items` needs from the race. */
export interface ItemHost {
  readonly state: RaceState;
  readonly track: Track;
  readonly events: RaceEvent[];
  /** Moves a racer along the lap through its rings, as flying there would (the lane skip). */
  carry(i: number, r: Racer, toI: number, lat: number): void;
}

/** The odds of each item for a racer in this place, first to last leaning from `ITEMS[...].first` to `.last`. */
export function itemOdds(place: number, of: number): Array<[ItemId, number]> {
  const k = of > 1 ? (place - 1) / (of - 1) : 0;
  return ITEM_IDS.map((id) => [id, ITEMS[id].first + (ITEMS[id].last - ITEMS[id].first) * k] as [ItemId, number]).filter(([id, w]) => w > 0 && !(place === 1 && (id === 'seeker' || id === 'tether')));
}

function roll(rng: Rng, place: number, of: number): ItemId {
  const odds = itemOdds(place, of);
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

/** A hit (an item, or a Sentinel fence: `by` -1): spun out, unless a shield takes it. */
export function hit(h: ItemHost, p: number, by: number, item: ItemId | 'fence', x: number, z: number): void {
  const r = h.state.racers[p];
  // under tow, home, or just back from a spin-out (RACE.safe): nothing lands
  if (!r || r.tow > 0 || r.finish >= 0 || r.safe > 0) return;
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
    if (r.roll > 0) { r.roll = Math.max(0, r.roll - dt); if (r.roll === 0) h.events.push({ type: 'item', p: i, item: r.item as ItemId }); }
    if (r.item && r.roll === 0) r.itemT += dt;
    // a crate flown through
    if (r.tow === 0 && r.finish < 0) {
      const rad = duelShip(r.ship).r + ITEM.crate.r;
      t.crates.forEach((c, k) => {
        if (it.crates[k]! > 0 || Math.abs(r.i - c.i) > 12 && Math.abs(r.i - c.i) < t.n - 12) return;
        if (dhypot(r.s.x - c.x, r.s.z - c.z) > rad) return;
        it.crates[k] = ITEM.crate.back;
        h.events.push({ type: 'crate', p: i, x: c.x, z: c.z });
        if (!r.item) { r.item = roll(rng, r.place, n); r.roll = ITEM.crate.roll; r.itemT = 0; }
      });
    }
    // used: on the press, once the roll is done
    const c = ctl[i];
    const press = !!c?.item && !r.itemHeld;
    r.itemHeld = !!c?.item;
    if (press && r.item && r.roll === 0 && r.tow === 0 && r.spin === 0 && st.phase === 'race') use(h, i, r);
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
    if (!r || r.tow > 0) return;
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
      if (left < ITEM.seeker.reach) { hit(h, s.to, s.by, 'seeker', q.s.x, q.s.z); return false; }
    }
    const i = Math.floor(s.along / per) % t.n, p = place(t, i, s.lat);
    s.x = p.x; s.z = p.z;
    return true;
  });
}

function use(h: ItemHost, i: number, r: Racer): void {
  const st = h.state, t = h.track, it = st.items, item = r.item as ItemId;
  r.item = ''; r.itemT = 0;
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
      break;
    }
    case 'web': {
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
  }
}
