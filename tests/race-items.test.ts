import { describe, expect, it } from 'vitest';
import { ITEM, ITEMS, RACE_SHIPS } from '../src/content/race';
import { IDLE_RACE } from '../src/sim/race/drive';
import { behindLeader, itemOdds } from '../src/sim/race/items';
import { raceToDuel } from '../src/sim/race/room';
import { gap, place } from '../src/sim/race/track';
import { RaceWorld, racerCap, type RaceEvent } from '../src/sim/race/world';

// Step 6 of the standalone plan, items v2 (docs/RACE.md "Items"): odds by the gap to the leader, boost cells in threes
// at the back, a held mine that guards, a web thrown or dropped, the Bolt, Overdrive and the seeker's lock-on.

/** Two pilots on Kellern, past the lights. */
function two(): RaceWorld {
  const w = new RaceWorld('kellern', [{ ship: 'c_patrol', bot: false }, { ship: 'g_hunter', bot: false }], 1);
  for (let k = 0; k < 60 * 4 + 5; k++) { w.step([IDLE_RACE, IDLE_RACE]); w.events.length = 0; }
  return w;
}

/** Put a seat at lane sample `i`, `lat` across, still. */
function at(w: RaceWorld, seat: number, i: number, lat = 0): void {
  const r = w.state.racers[seat]!, p = place(w.track, i, lat), along = i * (w.track.len / w.track.n);
  r.s.x = p.x; r.s.z = p.z; r.s.vx = 0; r.s.vz = 0; r.i = i; r.lat = lat; r.dist += gap(w.track, r.along, along); r.along = along;
  r.s.heading = Math.atan2(-w.track.tz[i]!, w.track.tx[i]!);
}

function steps(w: RaceWorld, n: number, first = IDLE_RACE): RaceEvent[] {
  const out: RaceEvent[] = [];
  for (let k = 0; k < n; k++) { w.step([k === 0 ? first : IDLE_RACE, IDLE_RACE]); out.push(...w.events); w.events.length = 0; }
  return out;
}

describe('items v2', () => {
  it('odds go by the gap to the leader: a close second gets nothing special, far back gets the catch-up items', () => {
    const weight = (behind: number, place: number, id: string): number => itemOdds(behind, place, 8).find(([k]) => k === id)?.[1] ?? 0;
    // the leader: no catch-up item at all
    for (const [id] of itemOdds(0, 1, 8)) expect(ITEMS[id].catchUp, id).toBeFalsy();
    // half a second back in second place is all but the leader's draw
    expect(weight(0.5, 2, 'seeker')).toBeLessThan(3);
    expect(weight(0.5, 2, 'mine')).toBeGreaterThan(20);
    // far back: the catch-up items lead
    expect(weight(10, 6, 'seeker')).toBeGreaterThan(weight(10, 6, 'mine'));
    // the bolt is the middle's; Overdrive only for the last two places
    expect(weight(3, 4, 'bolt')).toBeGreaterThan(weight(0.2, 2, 'bolt'));
    expect(weight(3, 4, 'bolt')).toBeGreaterThan(weight(10, 8, 'bolt'));
    expect(weight(10, 6, 'overdrive')).toBe(0);
    expect(weight(10, 7, 'overdrive')).toBeGreaterThan(0);
  });

  it('seconds behind the leader come from the distance between them', () => {
    const w = two();
    at(w, 0, 200); at(w, 1, 300);
    const d = w.state.racers[1]!.dist - w.state.racers[0]!.dist;
    expect(behindLeader(w.state, w.state.racers[0]!)).toBeCloseTo(d / ITEM.odds.pace, 5);
    expect(behindLeader(w.state, w.state.racers[1]!)).toBe(0);
  });

  it('a boost cell in the back half comes in threes, and stays in hand till the third', () => {
    const w = two(), r = w.state.racers[0]!;
    at(w, 0, 200); at(w, 1, 260);
    steps(w, 1);
    r.item = 'cell'; r.uses = ITEM.cell.back; r.roll = 0;
    for (let k = 0; k < 3; k++) {
      expect(r.item).toBe('cell');
      const ev = steps(w, 2, { ...IDLE_RACE, item: true });
      expect(ev.filter((e) => e.type === 'use').length).toBe(1);
    }
    expect(r.item).toBe('');
  });

  it('a mine held ready takes a seeker for its ship', () => {
    const w = two(), a = w.state.racers[0]!, b = w.state.racers[1]!;
    at(w, 0, 200); at(w, 1, 260);
    steps(w, 1);
    b.item = 'mine'; b.roll = 0; b.uses = 1;
    a.item = 'seeker'; a.roll = 0; a.uses = 1;
    const ev = steps(w, 60 * 4, { ...IDLE_RACE, item: true });
    expect(ev.some((e) => e.type === 'lock' && e.p === 1)).toBe(true);
    expect(ev.some((e) => e.type === 'guard' && e.p === 1)).toBe(true);
    expect(ev.some((e) => e.type === 'hit')).toBe(false);
    expect(b.item).toBe('');
    expect(b.spin).toBe(0);
  });

  it('a web goes ahead, or behind when held back', () => {
    for (const back of [false, true]) {
      const w = two(), r = w.state.racers[0]!;
      at(w, 0, 300);
      steps(w, 1);
      r.item = 'web'; r.roll = 0; r.uses = 1;
      steps(w, 1, { ...IDLE_RACE, item: true, back });
      const web = w.state.items.webs[0]!;
      const hx = Math.cos(r.s.heading), hz = -Math.sin(r.s.heading);
      const ahead = (web.x - r.s.x) * hx + (web.z - r.s.z) * hz;
      expect(ahead > 0).toBe(!back);
    }
  });

  it('a bolt flies straight, bounces off the rails twice and stops at the third', () => {
    const w = two(), r = w.state.racers[0]!;
    at(w, 0, 300);
    at(w, 1, 600);
    steps(w, 1);
    // fired across the lane, so it meets the rails at once and often
    r.s.heading += 1.2;
    r.item = 'bolt'; r.roll = 0; r.uses = 1;
    const ev = steps(w, 60 * 3, { ...IDLE_RACE, item: true });
    expect(ev.filter((e) => e.type === 'bounce').length).toBe(ITEM.bolt.bounces);
    expect(w.state.items.bolts.length).toBe(0);
  });

  it('a bolt spins out a ship in line ahead', () => {
    const w = two(), r = w.state.racers[0]!, q = w.state.racers[1]!, i = Math.round(w.track.n * 0.63);
    // on a straight, the other ship a little way up it
    at(w, 0, i); at(w, 1, i + 8);
    steps(w, 1);
    r.item = 'bolt'; r.roll = 0; r.uses = 1;
    const ev = steps(w, 60, { ...IDLE_RACE, item: true });
    expect(ev.some((e) => e.type === 'hit' && e.p === 1 && e.item === 'bolt')).toBe(true);
    // spun out, and still in the moment after where nothing lands
    expect(q.safe).toBeGreaterThan(0);
  });

  it('Overdrive: faster, nothing lands, and it shoves a ship aside', () => {
    const w = two(), r = w.state.racers[0]!, q = w.state.racers[1]!;
    at(w, 0, 300);
    steps(w, 1);
    const cap = racerCap(r);
    r.item = 'overdrive'; r.roll = 0; r.uses = 1;
    steps(w, 1, { ...IDLE_RACE, item: true });
    expect(r.over).toBeGreaterThan(0);
    expect(racerCap(r)).toBeGreaterThan(cap * (ITEM.overdrive.k - 0.05));
    // a mine under it: gone, and nothing happens
    w.state.items.mines.push({ x: r.s.x, z: r.s.z, t: 5, by: 1 });
    steps(w, 1);
    expect(r.spin).toBe(0);
    // a ship side by side: it gives way, the Overdrive ship hardly moves
    at(w, 1, r.i, r.lat + 1.2);
    const rx = r.s.x, rz = r.s.z, qx = q.s.x, qz = q.s.z, d = Math.hypot(qx - rx, qz - rz), nx = (qx - rx) / d, nz = (qz - rz) / d;
    steps(w, 1);
    // along the line between them: the other ship is pushed away far more than the Overdrive ship
    const dq = (q.s.x - qx) * nx + (q.s.z - qz) * nz, dr = -((r.s.x - rx) * nx + (r.s.z - rz) * nz);
    expect(dq).toBeGreaterThan(0);
    expect(dq).toBeGreaterThan(dr * 2 * RACE_SHIPS[r.ship].weight / RACE_SHIPS[q.ship].weight);
    // and it runs out
    steps(w, 60 * (ITEM.overdrive.t + 0.2));
    expect(r.over).toBe(0);
  });

  it('held back goes over the wire on the brake', () => {
    expect(raceToDuel({ ...IDLE_RACE, back: true }).brk).toBe(true);
    expect(raceToDuel({ ...IDLE_RACE }).brk).toBe(false);
  });
});
