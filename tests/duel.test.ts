import { describe, expect, it } from 'vitest';
import { ARMIES, BATTLE, DUEL_SHIPS, GATE, UNLOCK, armiesOf, duelShip, shipFor, type DuelShipId } from '../src/content/duel';
import { dhypot } from '../src/core/dmath';
import { botControls } from '../src/sim/duel/bot';
import { bladeAt, DuelWorld, gateFace, gateX, turretAt } from '../src/sim/duel/world';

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

  it('lays out a bigger arena with clear spawns and clear water round each gate', () => {
    const w = new DuelWorld(5, ['c_patrol']);
    expect(w.arena.radius).toBeGreaterThan(300);
    expect(w.arena.rocks.length).toBeGreaterThan(70);
    for (const side of w.arena.spawns) for (const s of side) for (const r of w.arena.rocks) expect(dhypot(s.x - r.x, s.z - r.z)).toBeGreaterThan(r.r + 10);
    for (const r of w.arena.rocks) for (const side of [0, 1]) expect(dhypot(r.x - gateX(side), r.z)).toBeGreaterThan(60);
    // every spawn in front of its own gate
    w.arena.spawns.forEach((ss, side) => { for (const s of ss) expect((s.x - gateX(side)) * gateFace(side)).toBeGreaterThan(15); });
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

  it('a gate: a ship through its open middle is a breach and goes home; a blade turns it back and hurts', () => {
    const w = new DuelWorld(12, ['c_patrol', 'g_interceptor']);
    const a = w.state.players[0]!;
    // side 0's ship runs at side 1's gate (at +x, facing -x) down the middle
    const fly = (z: number) => {
      const p = w.state.players[0]!;
      p.protect = 0; p.s.x = gateX(1) - 6; p.s.z = z; p.s.heading = 0; p.s.vx = 40; p.s.vz = 0;
      for (let n = 0; n < 30; n++) { w.step([{ ...IDLE, thrust: 1 }, IDLE]); if (w.events.some((e) => e.type === 'breach' || e.type === 'blade')) break; }
    };
    fly(0);
    expect(w.state.gates[1].breaches).toBe(1);
    expect(w.state.players[0]!.points).toBe(BATTLE.breachPoints);
    expect((w.state.players[0]!.s.x - gateX(0)) * gateFace(0)).toBeGreaterThan(0);
    expect(Math.abs(w.state.players[0]!.s.x - gateX(0))).toBeLessThan(40);
    // a blade over the outer throat: wait for one, and fly into it
    w.events.length = 0;
    let tick = w.state.tick;
    while (!bladeAt(1, GATE.throat * 0.8, tick + 9)) { w.step([IDLE, IDLE]); tick = w.state.tick; }
    const hull = w.state.players[0]!.hull + w.state.players[0]!.shield;
    fly(GATE.throat * 0.8);
    expect(w.state.gates[1].breaches).toBe(1);
    expect(w.state.players[0]!.hull + w.state.players[0]!.shield).toBeLessThan(hull);
    void a;
  });

  it('a gate: lances barely mark it, torpedoes bite, and its turrets fire on enemies and can be shot out', () => {
    const w = new DuelWorld(15, ['c_enforcer', 'g_interceptor']);
    const p = w.state.players[0]!, g = w.state.gates[1];
    const full = g.hp;
    // the turrets open up on a ship in reach
    p.protect = 0; p.s.x = gateX(1) - 60; p.s.z = 0; p.s.heading = 0;
    let shots = 0;
    for (let n = 0; n < 120; n++) { w.step([IDLE, IDLE]); shots += w.events.filter((e) => e.type === 'turretShot').length; w.events.length = 0; }
    expect(shots).toBeGreaterThan(2);
    // a turret shot out, worth points, and back in time
    const hurt = w as unknown as { hurtTurret: (s: number, k: number, d: number, by: number) => void; hurtGate: (s: number, d: number, by: number, x: number, z: number) => void; blast: (x: number, z: number, r: number, d: number, k: string, by: number) => void };
    const pts = w.state.players[0]!.points;
    hurt.hurtTurret(1, 0, 999, 0);
    expect(g.turrets[0]!.hp).toBe(0);
    expect(w.state.players[0]!.points).toBe(pts + BATTLE.turretPoints);
    for (let n = 0; n < 60 * (GATE.turretRebuild + 1); n++) w.step([null, null]);
    expect(w.state.gates[1].turrets[0]!.hp).toBe(GATE.turretHp);
    // a torpedo's blast at the ring does far more than a lance at a post
    const g1 = w.state.gates[1];
    const before = g1.hp;
    hurt.blast(gateX(1), 0, 9, 6, 'torpedo', 0);
    const torp = before - g1.hp;
    expect(torp).toBeCloseTo(6 * GATE.blastMult, 5);
    expect(1.4 * GATE.laserMult).toBeLessThan(torp / 10);
    expect(g1.hp).toBeLessThan(full);
    void turretAt;
  });

  it('a battle ends when a gate falls, rests, and the next starts from scratch', () => {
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
    expect(w.state.gates.map((g) => [g.hp, g.breaches])).toEqual([[w.state.goal, 0], [w.state.goal, 0]]);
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

  it('every army fights: bot battles for each pairing do damage on both sides', () => {
    const ids = Object.values(ARMIES).map((a) => a.ships[0]);
    for (const a of ids) for (const b of ids) {
      if (a === b || duelShip(a).army > duelShip(b).army) continue;
      const w = new DuelWorld(21, [a, b], undefined, 3);
      for (let n = 0; n < 60 * 180 && w.state.won < 0; n++) w.step([null, null]);
      expect(w.state.score[0] + w.state.score[1], `${a} v ${b}`).toBeGreaterThan(4);
      const g = w.state.gates;
      expect(g[0].hp < w.state.goal || g[0].breaches > 0 || g[1].hp < w.state.goal || g[1].breaches > 0, `${a} v ${b} gates`).toBe(true);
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

  it('takes the creator’s settings: four ships a side, or none, and the gates’ strength', () => {
    const four = new DuelWorld(41, ['c_patrol'], undefined, 4, 500);
    four.step([null]);
    expect(four.seats).toEqual([0, 8, 9, 10, 12, 13, 14, 15]);
    expect(four.state.gates[0].hp).toBe(500);
    for (let n = 0; n < 60 * 60 * 15 && four.state.won < 0; n++) four.step([null]);
    expect(four.state.won).toBeGreaterThanOrEqual(0);
    const none = new DuelWorld(41, ['c_patrol', 'g_interceptor'], undefined, 0, 1400);
    none.step([null, null]);
    expect(none.seats).toEqual([0, 1]);
    expect(none.state.gates[1].hp).toBe(1400);
  });
});
