import { describe, expect, it } from 'vitest';
import { ARMIES, BATTLE, DUEL_SHIPS, GATE, UNLOCK, armiesOf, duelShip, fenceAt, shipFor, type DuelShipId } from '../src/content/duel';
import { dhypot } from '../src/core/dmath';
import { botControls } from '../src/sim/duel/bot';
import { bladeAt, DuelWorld, gateFace, gateX, gateMineAt, inDamper, pylonAt, runLives, sealed, turretAt } from '../src/sim/duel/world';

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
        expect(fenceAt(p.s.x, p.s.z)).toBeLessThanOrEqual(1.0001);
      }
    });
  });

  it('the fence holds a ship flying straight at it, and stings', () => {
    const w = new DuelWorld(3, ['g_interceptor', null]);
    const p = w.state.players[0]!;
    p.s.x = 0; p.s.z = -200; p.s.heading = Math.PI / 2;
    let stung = 0;
    for (let n = 0; n < 600; n++) {
      w.step([{ ...IDLE, thrust: 1 }, null]);
      stung += w.events.filter((e) => e.type === 'fenceHit').length;
      w.events.length = 0;
      const q = w.state.players[0]!;
      if (q.alive) expect(fenceAt(q.s.x, q.s.z)).toBeLessThanOrEqual(1.0001);
    }
    expect(stung).toBeGreaterThan(0);
  });

  it('lays out a long lane with clear spawns and clear water round each gate and its pylons', () => {
    const w = new DuelWorld(5, ['c_patrol']);
    expect(w.arena.long).toBeGreaterThan(w.arena.wide * 2);
    expect(gateX(1) - gateX(0)).toBeGreaterThan(800);
    expect(w.arena.rocks.length).toBeGreaterThan(100);
    for (const r of w.arena.rocks) for (const side of [0, 1]) for (const k of [0, 1]) { const at = pylonAt(side, k); expect(dhypot(r.x - at.x, r.z - at.z)).toBeGreaterThan(r.r + 20); }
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

  it('a gate: sealed while both pylons stand; open, a run costs that side a fifth of its lives, is free to the runner and sends it home; a blade turns it back', () => {
    const w = new DuelWorld(12, ['c_patrol', 'g_interceptor']);
    const g = w.state.gates[1];
    // side 0's ship runs at side 1's gate (at +x, facing -x) down the middle
    const fly = (z: number) => {
      const p = w.state.players[0]!;
      p.protect = 0; p.s.x = gateX(1) - 6; p.s.z = z; p.s.heading = 0; p.s.vx = 40; p.s.vz = 0;
      for (let n = 0; n < 30; n++) { w.step([{ ...IDLE, thrust: 1 }, IDLE]); if (w.events.some((e) => e.type === 'run' || e.type === 'blade')) break; }
    };
    expect(sealed(g)).toBe(true);
    fly(0);
    expect(w.events.some((e) => e.type === 'blade' && e.sealed)).toBe(true);
    expect(g.runs).toBe(0);
    // a pylon down opens it
    (w as unknown as { hurtPylon: (s: number, k: number, d: number, by: number) => void }).hurtPylon(1, 0, 999, 0);
    expect(sealed(g)).toBe(false);
    Object.assign(w.state.players[0]!, { hull: duelShip('c_patrol').hull, shield: duelShip('c_patrol').shield });
    const pts = w.state.players[0]!.points, hull = w.state.players[0]!.hull;
    w.events.length = 0;
    fly(0);
    expect(g.runs).toBe(1);
    expect(g.lives).toBe(w.state.goal - runLives(w.state.goal));
    // the run itself cost nothing (the points may open the next ship, so its hull is a share, not equal)
    expect(w.events.some((e) => e.type === 'hit' && e.p === 0 && e.by === 'run')).toBe(false);
    void hull;
    expect(w.state.players[0]!.points).toBe(pts + BATTLE.runPoints);
    expect((w.state.players[0]!.s.x - gateX(0)) * gateFace(0)).toBeGreaterThan(0);
    expect(Math.abs(w.state.players[0]!.s.x - gateX(0))).toBeLessThan(40);
    // a blade over the outer throat: wait for one (and the throat to open again), and fly into it
    w.events.length = 0;
    let tick = w.state.tick;
    while (g.shut > 0 || !bladeAt(1, GATE.throat * 0.8, tick + 9)) { w.step([IDLE, IDLE]); tick = w.state.tick; }
    const before = w.state.players[0]!.hull + w.state.players[0]!.shield;
    fly(GATE.throat * 0.8);
    expect(g.runs).toBe(1);
    expect(w.state.players[0]!.hull + w.state.players[0]!.shield).toBeLessThan(before);
  });

  it('a gate’s mines go off under an enemy and are laid again; its damping field slows enemies only', () => {
    const w = new DuelWorld(16, ['c_patrol', 'g_interceptor']);
    const g = w.state.gates[1], at = gateMineAt(1, 3);
    const p = w.state.players[0]!;
    p.protect = 0; p.s.x = at.x; p.s.z = at.z; p.s.vx = 0; p.s.vz = 0;
    const hull = p.hull + p.shield;
    w.step([IDLE, IDLE]);
    expect(g.mines[3]).toBeGreaterThan(0);
    expect(w.state.players[0]!.hull + w.state.players[0]!.shield).toBeLessThan(hull);
    for (let n = 0; n < 60 * (GATE.mineRearm + 1); n++) w.step([null, null]);
    expect(w.state.gates[1].mines[3]).toBe(0);
    // flat out into the damping field: held to a share of top speed
    const q = w.state.players[0]!;
    Object.assign(q, { alive: true, protect: 99 });
    q.s.x = gateX(1) - 70; q.s.z = 15; q.s.heading = 0; q.s.vx = 80; q.s.vz = 0;
    expect(inDamper(1, q.s.x, q.s.z)).toBe(true);
    w.step([{ ...IDLE, thrust: 1 }, IDLE]);
    expect(Math.hypot(q.s.vx, q.s.vz)).toBeLessThan(60 * GATE.damp);
    expect(runLives(25)).toBe(5);
    expect(runLives(40)).toBe(8);
  });

  it('a ship lost costs its side a life', () => {
    const w = new DuelWorld(9, ['c_patrol', 'g_interceptor']);
    const f = w.state.players[1]!;
    f.protect = 0;
    (w as unknown as { hurt: (i: number, p: unknown, d: number, by: string, from: number) => void }).hurt(1, f, 999, 'laser', 0);
    expect(w.state.gates.map((g) => g.lives)).toEqual([w.state.goal, w.state.goal - 1]);
  });

  it('a gate’s turrets fire on enemies and can be shot out, and so can its pylons; both come back', () => {
    const w = new DuelWorld(15, ['c_enforcer', 'g_interceptor']);
    const p = w.state.players[0]!, g = w.state.gates[1];
    p.protect = 0; p.s.x = gateX(1) - 60; p.s.z = 0; p.s.heading = 0;
    let shots = 0;
    for (let n = 0; n < 120; n++) { w.step([IDLE, IDLE]); shots += w.events.filter((e) => e.type === 'turretShot').length; w.events.length = 0; }
    expect(shots).toBeGreaterThan(2);
    const hurt = w as unknown as { hurtTurret: (s: number, k: number, d: number, by: number) => void; hurtPylon: (s: number, k: number, d: number, by: number) => void };
    const pts = w.state.players[0]!.points;
    hurt.hurtTurret(1, 0, 999, 0);
    expect(g.turrets[0]!.hp).toBe(0);
    expect(w.state.players[0]!.points).toBe(pts + BATTLE.turretPoints);
    hurt.hurtPylon(1, 1, 999, 0);
    expect(g.pylons[1]!.hp).toBe(0);
    expect(w.state.players[0]!.points).toBe(pts + BATTLE.turretPoints + BATTLE.pylonPoints);
    for (let n = 0; n < 60 * (Math.max(GATE.turretRebuild, GATE.pylonRebuild) + 1); n++) w.step([null, null]);
    expect(w.state.gates[1].turrets[0]!.hp).toBe(GATE.turretHp);
    expect(w.state.gates[1].pylons[1]!.hp).toBe(GATE.pylonHp);
    void turretAt; void pylonAt;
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
    expect(w.state.gates.map((g) => [g.lives, g.runs, g.pylons.every((p) => p.hp === GATE.pylonHp)])).toEqual([[w.state.goal, 0, true], [w.state.goal, 0, true]]);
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
      for (let n = 0; n < 60 * 150 && w.state.won < 0; n++) w.step([null, null]);
      expect(w.state.score[0] + w.state.score[1], `${a} v ${b}`).toBeGreaterThan(4);
      const g = w.state.gates;
      expect(g[0].lives < w.state.goal && g[1].lives < w.state.goal, `${a} v ${b} lives`).toBe(true);
    }
  }, 30_000);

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

  it('takes the creator’s settings: four ships a side, or none, and the lives a side', () => {
    const four = new DuelWorld(41, ['c_patrol'], undefined, 4, 15);
    four.step([null]);
    expect(four.seats).toEqual([0, 8, 9, 10, 12, 13, 14, 15]);
    expect(four.state.gates[0].lives).toBe(15);
    for (let n = 0; n < 60 * 60 * 15 && four.state.won < 0; n++) four.step([null]);
    expect(four.state.won).toBeGreaterThanOrEqual(0);
    const none = new DuelWorld(41, ['c_patrol', 'g_interceptor'], undefined, 0, 40);
    none.step([null, null]);
    expect(none.seats).toEqual([0, 1]);
    expect(none.state.gates[1].lives).toBe(40);
  });
});
