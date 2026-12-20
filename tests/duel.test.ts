import { describe, expect, it } from 'vitest';
import { ARMIES, BATTLE, DUEL_SHIPS, UNLOCK, armiesOf, duelShip, shipFor, type DuelShipId } from '../src/content/duel';
import { dhypot } from '../src/core/dmath';
import { botControls } from '../src/sim/duel/bot';
import { DuelWorld } from '../src/sim/duel/world';

const IDLE = { turn: 0, thrust: 0, roll: false, brk: false, rollDir: 0 as const, fire: false, torpedo: false };
const fight = (w: DuelWorld, steps: number, each?: (w: DuelWorld) => void) => {
  for (let n = 0; n < steps; n++) {
    w.step(w.state.players.map((p, i) => (p ? botControls(w.state, w.arena, i) : null)));
    w.events.length = 0;
    each?.(w);
  }
};

describe('the battle', () => {
  it('plays out the same from the same seed and controls', () => {
    const a = new DuelWorld(7, ['c_patrol', 'g_interceptor'], undefined, 3), b = new DuelWorld(7, ['c_patrol', 'g_interceptor'], undefined, 3);
    fight(a, 3600); fight(b, 3600);
    expect(a.checksum()).toBe(b.checksum());
  });

  it('rewinds to a snapshot and replays to the same bits', () => {
    const w = new DuelWorld(11, ['c_patrol', 'o_ambush'], undefined, 3);
    fight(w, 900);
    const snap = w.snapshot();
    fight(w, 600);
    const end = w.checksum();
    w.restore(snap);
    fight(w, 600);
    expect(w.checksum()).toBe(end);
  });

  it('takes its armies from the first ships, and puts every pilot on its army’s side in the first ship', () => {
    expect(armiesOf(['g_hunter', null, 'o_ambush'])).toEqual(['gutter', 'office']);
    expect(armiesOf(['c_patrol', 'c_enforcer'])).toEqual(['custody', 'gutter']);
    const w = new DuelWorld(4, ['g_hunter', 'o_plasma', 'c_patrol']);
    expect(w.state.armies).toEqual(['gutter', 'office']);
    const [a, b, c] = w.state.players;
    expect([a!.ship, a!.team]).toEqual(['g_interceptor', 0]);
    expect([b!.ship, b!.team]).toEqual(['o_ambush', 1]);
    // custody isn't in this battle: the side with fewer pilots, in its army's ship
    expect(c!.ship).toBe(ARMIES[w.state.armies[c!.team]!].ships[0]);
    // side 0 starts west, side 1 east
    expect(a!.s.x).toBeLessThan(0);
    expect(b!.s.x).toBeGreaterThan(0);
  });

  it('keeps ships out of rock and inside the fence', () => {
    const w = new DuelWorld(3, ['g_interceptor', 'o_ambush'], undefined, 3);
    fight(w, 60 * 120, (w) => {
      for (const p of w.state.players) {
        if (!p?.alive) continue;
        expect(dhypot(p.s.x, p.s.z)).toBeLessThanOrEqual(w.arena.radius);
      }
    });
  });

  it('the fence holds a ship flying straight at it, and stings', () => {
    const w = new DuelWorld(3, ['g_interceptor', null]);
    const p = w.state.players[0]!;
    p.s.x = 0; p.s.z = -300; p.s.heading = Math.PI / 2;
    let stung = 0;
    for (let n = 0; n < 600; n++) {
      w.step([{ ...IDLE, thrust: 1 }, null]);
      stung += w.events.filter((e) => e.type === 'fenceHit').length;
      w.events.length = 0;
      const q = w.state.players[0]!;
      if (q.alive) expect(dhypot(q.s.x, q.s.z)).toBeLessThanOrEqual(w.arena.radius);
    }
    expect(stung).toBeGreaterThan(0);
  });

  it('lays out a bigger arena with clear spawns and a clear relay', () => {
    const w = new DuelWorld(5, ['c_patrol']);
    expect(w.arena.radius).toBeGreaterThan(300);
    expect(w.arena.rocks.length).toBeGreaterThan(70);
    for (const side of w.arena.spawns) for (const s of side) for (const r of w.arena.rocks) expect(dhypot(s.x - r.x, s.z - r.z)).toBeGreaterThan(r.r + 10);
    for (const r of w.arena.rocks) expect(dhypot(r.x, r.z)).toBeGreaterThan(BATTLE.relayR + r.r);
  });

  it('no friendly fire: a side’s lances, torpedoes and mines pass its own ships', () => {
    const w = new DuelWorld(6, ['g_interceptor', null, 'g_hunter']);
    const [a, , b] = w.state.players;
    expect(a!.team).toBe(b!.team);
    a!.protect = b!.protect = 0;
    a!.s.x = 0; a!.s.z = 0; a!.s.heading = 0;
    b!.s.x = 12; b!.s.z = 0;
    const hull = b!.hull;
    for (let n = 0; n < 120; n++) w.step([{ ...IDLE, fire: true, torpedo: n % 20 === 0 }, null, null]);
    expect(w.state.players[2]!.hull).toBe(hull);
  });

  it('kills score for the side, and points open the army’s next ships', () => {
    const w = new DuelWorld(9, ['c_patrol', 'g_interceptor']);
    const me = w.state.players[0]!, foe = w.state.players[1]!;
    me.protect = foe.protect = 0;
    let unlocked: DuelShipId[] = [];
    for (let k = 0; k < UNLOCK[2]; k++) {
      const f = w.state.players[1]!;
      f.protect = 0; f.s.invuln = 0;
      // a hit that finishes it, from seat 0
      (w as unknown as { hurt: (i: number, p: unknown, d: number, by: string, from: number) => void }).hurt(1, f, 999, 'laser', 0);
      for (const e of w.events) if (e.type === 'unlock') unlocked.push(e.ship);
      w.events.length = 0;
      for (let n = 0; n < 60 * 7; n++) w.step([IDLE, IDLE]);
    }
    expect(w.state.score).toEqual([UNLOCK[2], 0]);
    expect(unlocked).toEqual(['c_enforcer', 'c_cruiser']);
    expect(w.state.players[0]!.ship).toBe('c_cruiser');
    expect(shipFor('custody', 0)).toBe('c_patrol');
  });

  it('the relay: one side alone takes it and scores while it holds it; both there, it stays put', () => {
    const w = new DuelWorld(12, ['c_patrol', 'g_interceptor']);
    const [a, b] = w.state.players;
    a!.s.x = 0; a!.s.z = 0; a!.s.vx = 0; a!.s.vz = 0;
    for (let n = 0; n < 60 * (BATTLE.capture + 0.5); n++) { w.state.players[0]!.s.x = 0; w.state.players[0]!.s.z = 0; w.step([IDLE, IDLE]); }
    expect(w.state.relay.owner).toBe(0);
    expect(w.state.players[0]!.points).toBe(BATTLE.capturePoints);
    // the enemy comes in: contested, nothing moves
    const bal = w.state.relay.bal;
    w.state.players[1]!.s.x = 3; w.state.players[1]!.s.z = 0;
    w.step([IDLE, IDLE]);
    expect(w.state.relay.in).toBe(2);
    expect(w.state.relay.bal).toBe(bal);
    // b leaves; a holds it long enough to score
    w.state.players[1]!.s.x = 200;
    for (let n = 0; n < 60 * (BATTLE.every + 1); n++) w.step([IDLE, IDLE]);
    expect(w.state.score[0]).toBeGreaterThanOrEqual(1);
    void b;
  });

  it('a battle ends at the goal, rests, and the next starts from scratch', () => {
    const w = new DuelWorld(13, ['c_patrol', 'g_interceptor'], undefined, 3);
    let won = -1, battles = 1;
    for (let n = 0; n < 60 * 60 * 12 && battles < 2; n++) {
      w.step(w.state.players.map(() => null));
      for (const e of w.events) { if (e.type === 'won') won = e.side; if (e.type === 'battle') battles = e.n; }
      w.events.length = 0;
    }
    expect(won).toBeGreaterThanOrEqual(0);
    expect(battles).toBe(2);
    expect(w.state.score).toEqual([0, 0]);
    for (const p of w.state.players) if (p) { expect(p.points).toBe(0); expect(duelShip(p.ship).tier).toBe(0); }
  });

  it('keeps each side at its fill with bots, who make way for pilots', () => {
    const w = new DuelWorld(31, ['c_patrol'], undefined, 3);
    w.step([null]);
    expect(w.seats).toEqual([0, 8, 9, 12, 13, 14]);
    w.join(1, 'g_interceptor');
    w.step([null, null]);
    expect(w.seats).toEqual([0, 1, 8, 9, 12, 13]);
    w.join(2, 'c_patrol');
    w.step([null, null, null]);
    expect(w.seats).toEqual([0, 1, 2, 8, 12, 13]);
    w.leave(1); w.leave(2);
    w.step([null]);
    expect(w.seats).toEqual([0, 8, 9, 12, 13, 14]);
    for (let k = 0; k < 90 * 60; k++) w.step([null]);
    expect(w.state.score[0] + w.state.score[1]).toBeGreaterThan(0);
  });

  it('every army can win: bot battles for each pairing score on both sides', () => {
    const ids = Object.values(ARMIES).map((a) => a.ships[0]);
    for (const a of ids) for (const b of ids) {
      if (a === b || duelShip(a).army > duelShip(b).army) continue;
      const w = new DuelWorld(21, [a, b], undefined, 3);
      for (let n = 0; n < 60 * 180 && w.state.won < 0; n++) w.step([null, null]);
      expect(w.state.score[0] + w.state.score[1], `${a} v ${b}`).toBeGreaterThan(4);
    }
  });

  it('a ghost roll hides the ship from locks until it fires', () => {
    const w = new DuelWorld(14, ['o_ambush', 'c_patrol']);
    const p = w.state.players[0]!;
    p.protect = 0;
    w.step([{ ...IDLE, roll: true, rollDir: 1 }, IDLE]);
    expect(w.state.players[0]!.ghost).toBeGreaterThan(0);
    w.step([{ ...IDLE, fire: true }, IDLE]);
    expect(w.state.players[0]!.ghost).toBe(0);
    expect(DUEL_SHIPS.filter((s) => s.trait === 'ghost').every((s) => s.army === 'office')).toBe(true);
  });

  it('takes the creator’s settings: four ships a side, or none, and the points that win', () => {
    const four = new DuelWorld(41, ['c_patrol'], undefined, 4, 10);
    four.step([null]);
    expect(four.seats).toEqual([0, 8, 9, 10, 12, 13, 14, 15]);
    for (let n = 0; n < 60 * 60 * 10 && four.state.won < 0; n++) four.step([null]);
    expect(Math.max(...four.state.score)).toBe(10);
    const none = new DuelWorld(41, ['c_patrol', 'g_interceptor'], undefined, 0, 30);
    none.step([null, null]);
    expect(none.seats).toEqual([0, 1]);
    expect(none.state.goal).toBe(30);
  });
});
