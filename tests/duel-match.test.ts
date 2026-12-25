import { describe, expect, it } from 'vitest';
import { DUEL_DROP, DUEL_MAPS, DUEL_SHIPS, DUST, duelMap, WARP, duelShip, fenceAt, MATCH, RADAR, SIGHT, SPECIALS, pickCode, pickedShip, type DuelShipId } from '../src/content/duel';
import { botControls } from '../src/sim/duel/bot';
import { packControls, Rollback, unpackControls, type NetMsg } from '../src/sim/duel/rollback';
import { DuelWorld, fenceOf, type DuelControls, type DuelEvent, type DuelPlayer } from '../src/sim/duel/world';
import { Rng } from '../src/sim/rng';
import { ArenaCore, type Sock } from '../worker/duel';

// The Duel (docs/DUEL.md "The Duel"): one against one on a small mirrored field, one life a round, first to three
// rounds. The picks travel in the pilots' controls; a bot holds a corner nobody is in.

const IDLE: DuelControls = { turn: 0, thrust: 0, roll: false, brk: false, rollDir: 0, fire: false, torpedo: false };
const STEP = 1 / 60;

/** A Duel between two bots (nobody in either corner). */
const bots = (seed: number): DuelWorld => new DuelWorld(seed, [], undefined, 1, 25, 'duel');
/** A Duel between two pilots in seats 0 and 1. */
const pilots = (seed: number, a: DuelShipId = 'c_cruiser', b: DuelShipId = 'c_cruiser'): DuelWorld => new DuelWorld(seed, [a, b], undefined, 1, 25, 'duel');

/** Steps a world with the bots' own controls for any pilot (or the given ones), and collects the events. */
function run(w: DuelWorld, steps: number, ctl?: (w: DuelWorld, i: number) => DuelControls | null, stop?: (w: DuelWorld, e: DuelEvent[]) => boolean): DuelEvent[] {
  const all: DuelEvent[] = [];
  for (let n = 0; n < steps; n++) {
    w.step(w.state.players.map((p, i) => (!p ? null : ctl ? ctl(w, i) : botControls(w.state, w.arena, i))));
    all.push(...w.events);
    const e = w.events.splice(0);
    if (stop?.(w, e)) break;
  }
  return all;
}
const steps = (secs: number): number => Math.round(secs / STEP);
const match = (w: DuelWorld) => w.state.match!;

describe('the Duel', () => {
  it('lays its field out in mirror pairs, both ends alike', () => {
    for (const seed of [1, 2, 3, 99]) {
      const w = bots(seed), a = w.arena;
      const map = duelMap(a.map ?? 0);
      expect([a.long, a.wide]).toEqual([map.long, map.wide]);
      expect(a.rocks.length).toBeGreaterThan(40);
      expect(a.rocks.length % 2).toBe(0);
      for (const r of a.rocks) {
        // each rock has its twin through the middle, and none is near either end's start
        expect(a.rocks.some((q) => q.x === -r.x && q.z === -r.z && q.r === r.r)).toBe(true);
        for (const s of [a.spawns[0][0]!, a.spawns[1][0]!]) expect(Math.hypot(r.x - s.x, r.z - s.z)).toBeGreaterThan(r.r + 20);
      }
      expect(a.spawns[0][0]).toMatchObject({ x: -map.spawnX, z: 0 });
      expect(a.spawns[1][0]).toMatchObject({ x: map.spawnX, z: 0 });
    }
  });

  it('plays out the same from the same seed, and replays from a snapshot to the same bits', () => {
    const a = bots(7), b = bots(7);
    run(a, steps(80)); run(b, steps(80));
    expect(a.checksum()).toBe(b.checksum());
    const snap = a.snapshot();
    run(a, steps(30));
    const end = a.checksum();
    a.restore(snap);
    run(a, steps(30));
    expect(a.checksum()).toBe(end);
  });

  it('plays rounds to a match of first to three, then a rematch that keeps the series', () => {
    const w = bots(5);
    const ev = run(w, steps(900), undefined, (_, e) => e.some((x) => x.type === 'matchOver'));
    const m = match(w);
    const rounds = ev.filter((e) => e.type === 'roundOver');
    expect(Math.max(...m.wins)).toBe(MATCH.toWin);
    expect(rounds.length).toBeGreaterThanOrEqual(MATCH.toWin);
    expect(rounds.length).toBeLessThanOrEqual(MATCH.toWin * 2 - 1 + 2);
    expect(m.series[m.matchWon as 0 | 1]).toBe(1);
    // each round started with a count and a go
    expect(ev.filter((e) => e.type === 'go')).toHaveLength(rounds.length);
    // the end, then (bots always want another) a new match: round one, nothing won, the series kept
    const again = run(w, steps(MATCH.endFor + 1), undefined, (_, e) => e.some((x) => x.type === 'match'));
    expect(again.find((e) => e.type === 'match')).toMatchObject({ again: true });
    expect(match(w)).toMatchObject({ round: 1, wins: [0, 0], phase: 'pick' });
    expect(match(w).series).toEqual(m.series);
  });

  it('keeps the ships still while they pick and count in, and lets nobody fire until the fight', () => {
    const w = pilots(3);
    const full: DuelControls = { ...IDLE, thrust: 1, turn: 1, fire: true, torpedo: true };
    const at = () => w.state.players.slice(0, 2).map((p) => [p!.s.x, p!.s.z]);
    const start = at();
    // a second of trying to fly while picking, then both locked, then the count
    run(w, 60, () => ({ ...full, pick: pickCode('g_striker') }));
    expect(match(w).phase).toBe('pick');
    expect(at()).toEqual(start);
    run(w, 2, () => ({ ...full, pick: pickCode('g_striker'), ready: true }));
    expect(match(w).phase).toBe('count');
    run(w, steps(MATCH.countFor) - 10, () => full);
    expect(match(w).phase).toBe('count');
    expect(at()).toEqual(start);
    expect(w.state.players.every((p) => !p || (p.bolts.length === 0 && p.torps.length === 0))).toBe(true);
    // both in the picked ship at their ends
    expect(w.state.players.slice(0, 2).map((p) => p!.ship)).toEqual(['g_striker', 'g_striker']);
    run(w, 20, () => full);
    expect(match(w).phase).toBe('fight');
    run(w, 30, () => full);
    expect(at()).not.toEqual(start);
  });

  it('locks a pick only with a ship on show: a lock left over from the last screen doesn’t count', () => {
    const w = pilots(4);
    run(w, 10, (_, i) => (i === 0 ? { ...IDLE, ready: true } : IDLE));
    expect(match(w).locked).toEqual([false, false]);
    run(w, 10, (_, i) => (i === 0 ? { ...IDLE, pick: pickCode('o_plasma') } : IDLE));
    expect(match(w).locked).toEqual([false, false]);
    expect(match(w).picks[0]).toBe('o_plasma');
    run(w, 2, (_, i) => (i === 0 ? { ...IDLE, pick: pickCode('o_plasma'), ready: true } : IDLE));
    expect(match(w).locked).toEqual([true, false]);
    // locked in is locked: a change of mind after it doesn't move the pick
    run(w, 2, (_, i) => (i === 0 ? { ...IDLE, pick: pickCode('c_patrol'), ready: true } : IDLE));
    expect(match(w).picks[0]).toBe('o_plasma');
  });

  it('has the round’s winner pick first, and the loser pick second, seeing it', () => {
    const w = pilots(6);
    run(w, 2, () => ({ ...IDLE, pick: pickCode('c_cruiser'), ready: true }));
    run(w, steps(MATCH.countFor) + 5, () => IDLE);
    expect(match(w).phase).toBe('fight');
    // corner 1 goes down: the round to corner 0
    w.state.players[1]!.alive = false;
    const ev = run(w, 1, () => IDLE);
    expect(ev.find((e) => e.type === 'roundOver')).toMatchObject({ corner: 0, how: 'kill' });
    expect(match(w).wins).toEqual([1, 0]);
    run(w, steps(MATCH.endFor) + 2, () => IDLE);
    expect(match(w)).toMatchObject({ phase: 'pick', round: 2, first: 0, stage: 0, t: expect.any(Number) });
    // the loser can't lock in yet
    run(w, 5, (_, i) => (i === 1 ? { ...IDLE, pick: pickCode('g_hunter'), ready: true } : { ...IDLE, pick: pickCode('t_lancer') }));
    expect(match(w).locked).toEqual([false, false]);
    expect(match(w).stage).toBe(0);
    // the winner locks: the loser's turn, the winner's ship there for it to see
    run(w, 2, (_, i) => (i === 0 ? { ...IDLE, pick: pickCode('t_lancer'), ready: true } : IDLE));
    expect(match(w)).toMatchObject({ stage: 1, locked: [true, false] });
    expect(match(w).picks[0]).toBe('t_lancer');
    expect(match(w).t).toBeGreaterThan(MATCH.secondFor - 0.2);
    // a lock still held from before its turn came doesn't count; a fresh one does
    run(w, 2, (_, i) => (i === 1 ? { ...IDLE, pick: pickCode('g_hunter'), ready: true } : IDLE));
    expect(match(w).phase).toBe('count');
    expect(w.state.players.slice(0, 2).map((p) => p!.ship)).toEqual(['t_lancer', 'g_hunter']);
  });

  it('runs out the clock on a pick: the ship on show goes in', () => {
    const w = pilots(8);
    run(w, steps(MATCH.pickFor) + 2, (_, i) => ({ ...IDLE, pick: pickCode(i === 0 ? 'g_interceptor' : 'o_shade') }));
    expect(match(w).phase).toBe('count');
    expect(w.state.players.slice(0, 2).map((p) => p!.ship)).toEqual(['g_interceptor', 'o_shade']);
  });

  it('closes the fence from a minute in, and holds both ships inside it', () => {
    const w = pilots(9);
    run(w, 2, () => ({ ...IDLE, pick: pickCode('c_cruiser'), ready: true }));
    run(w, steps(MATCH.countFor) + 5, () => IDLE);
    const k: number[] = [];
    const ev = run(w, steps(MATCH.closeBy) + 30, () => IDLE, (w) => {
      const m = match(w);
      if (Math.abs(m.clock - MATCH.closeFrom) < STEP / 2 || Math.abs(m.clock - (MATCH.closeFrom + MATCH.closeBy) / 2) < STEP / 2) k.push(m.fence);
      const [fl, fw] = fenceOf(w.state, w.arena);
      for (const p of w.state.players) if (p?.alive) expect(fenceAt(p.s.x, p.s.z, 0, fl, fw)).toBeLessThanOrEqual(1.0001);
      return false;
    });
    expect(ev.some((e) => e.type === 'closing')).toBe(true);
    expect(k[0]).toBe(1);
    expect(k[1]).toBeCloseTo((1 + MATCH.closeTo) / 2, 2);
    expect(match(w).fence).toBe(MATCH.closeTo);
    expect(match(w).phase).toBe('fight');
  });

  it('gives a round that runs out of time to the one with more of their ship left', () => {
    const w = pilots(10, 'c_cruiser', 'c_cruiser');
    run(w, 2, () => ({ ...IDLE, pick: pickCode('c_cruiser'), ready: true }));
    run(w, steps(MATCH.countFor) + 5, () => IDLE);
    // shields come back; hull doesn't
    w.state.players[0]!.hull -= 10;
    const ev = run(w, steps(MATCH.cap) + 5, () => IDLE, (_, e) => e.some((x) => x.type === 'roundOver'));
    expect(ev.find((e) => e.type === 'roundOver')).toMatchObject({ corner: 1, how: 'time' });
  });

  it('starts a fresh match when someone new takes a corner', () => {
    const w = new DuelWorld(12, ['c_patrol'], undefined, 1, 25, 'duel');
    // the bot holds the empty corner
    run(w, 5, (w, i) => (i === 0 ? { ...IDLE, pick: pickCode('c_patrol'), ready: true } : null));
    expect(w.corners()[1]).toBeGreaterThanOrEqual(8);
    match(w).series = [2, 1];
    match(w).wins = [1, 0];
    // a pilot takes seat 1: the corner the bot held; the bot makes way
    w.join(1, 'g_striker');
    const ev = run(w, 2, () => IDLE);
    expect(ev.find((e) => e.type === 'match')).toMatchObject({ again: false });
    expect(w.corners()).toEqual([0, 1]);
    expect(match(w)).toMatchObject({ round: 1, wins: [0, 0], series: [0, 0], phase: 'pick', first: -1 });
    expect(w.state.players.slice(8).every((p) => !p)).toBe(true);
  });

  it('boosts past top speed on a tank that runs dry and fills again, with the guns cold while it burns', () => {
    // Open Sky (seed 13): a clear run from the start
    const w = pilots(13, 'g_striker', 'g_striker');
    run(w, 2, () => ({ ...IDLE, pick: pickCode('g_striker'), ready: true }));
    run(w, steps(MATCH.countFor) + 5, () => IDLE);
    run(w, steps(3), (_, i) => (i === 0 ? { ...IDLE, thrust: 1 } : IDLE));
    const p = w.state.players[0]!, cruise = Math.hypot(p.s.vx, p.s.vz);
    run(w, steps(2), (_, i) => (i === 0 ? { ...IDLE, thrust: 1, boost: true, fire: true } : IDLE));
    expect(Math.hypot(p.s.vx, p.s.vz)).toBeGreaterThan(cruise * 1.4);
    expect(p.bolts.length).toBe(0);
    expect(p.boost).toBeLessThan(0.6);
    run(w, steps(3), (_, i) => (i === 0 ? { ...IDLE, thrust: 1, boost: true } : IDLE));
    expect(p.boost).toBe(0);
    expect(p.boosting).toBe(false);
    run(w, steps(9), (_, i) => (i === 0 ? { ...IDLE, thrust: 1 } : IDLE));
    expect(p.boost).toBe(1);
  });

  it('loses sight behind rock or past range, keeps the last place seen, and hears a shot from far off', () => {
    const w = pilots(15, 'g_striker', 'g_striker');
    run(w, 2, () => ({ ...IDLE, pick: pickCode('g_striker'), ready: true }));
    run(w, steps(MATCH.countFor) + 5, () => IDLE);
    const [a, b] = w.state.players as [DuelPlayer, DuelPlayer];
    const park = (p: DuelPlayer, x: number, z: number) => { p.s.x = x; p.s.z = z; p.s.vx = 0; p.s.vz = 0; };
    // a big rock between them
    const rock = [...w.arena.rocks].sort((r, q) => q.r - r.r)[0]!;
    park(a, rock.x - rock.r - 20, rock.z); park(b, rock.x + rock.r + 20, rock.z);
    run(w, 3, () => IDLE);
    expect(w.clear(a.s.x, a.s.z, b.s.x, b.s.z)).toBe(false);
    expect(b.hidden).toBeGreaterThan(0);
    expect(b.lastX).not.toBe(b.s.x);
    // a shot is heard through it, a long way round
    run(w, 20, (_, i) => (i === 1 ? { ...IDLE, fire: true } : IDLE));
    expect(b.hidden).toBe(0);
    expect(b.lastX).toBe(b.s.x);
    // past range in the open: unseen once the noise dies away
    let open: [number, number] | null = null;
    for (let x = -300; x <= 300 && !open; x += 10) if (w.clear(x, -200, x + 60, 200)) open = [x, x + 60];
    expect(open).not.toBeNull();
    park(a, open![0], -200); park(b, open![1], 200);
    run(w, steps(SIGHT.loud) + 2, () => IDLE);
    expect(b.hidden).toBeGreaterThan(0);
  });

  /** Two pilots in the given ships, counted in and parked facing each other in open space, `gap` apart. */
  function facing(a: DuelShipId, b: DuelShipId, gap = 40, seed = 21): [DuelWorld, DuelPlayer, DuelPlayer] {
    const w = pilots(seed, a, b);
    run(w, 2, (_, i) => ({ ...IDLE, pick: pickCode(i === 0 ? a : b), ready: true }));
    run(w, steps(MATCH.countFor) + 5, () => IDLE);
    const [p, q] = w.state.players as [DuelPlayer, DuelPlayer];
    let spot: [number, number] | null = null;
    for (let x = -200; x <= 200 && !spot; x += 7) for (let z = -100; z <= 100 && !spot; z += 9) {
      if (w.clear(x - 30, z, x + gap + 30, z) && w.clear(x - 30, z + 12, x + gap + 30, z + 12) && w.clear(x - 30, z - 12, x + gap + 30, z - 12)) spot = [x, z];
    }
    expect(spot).not.toBeNull();
    const park = (s: DuelPlayer, x: number, h: number) => { s.s.x = x; s.s.z = spot![1]; s.s.vx = 0; s.s.vz = 0; s.s.heading = h; };
    park(p, spot![0], 0); park(q, spot![0] + gap, Math.PI);
    return [w, p, q];
  }
  const press = (seat: number) => (_: DuelWorld, i: number): DuelControls => (i === seat ? { ...IDLE, roll: true } : IDLE);

  it('has no roll or quick turn: the roll key is the special, and it waits its cooldown', () => {
    const [w, p] = facing('c_patrol', 'c_patrol');
    const ev = run(w, 1, press(0));
    expect(p.s.rollT).toBeLessThan(0);
    expect(ev.some((e) => e.type === 'special' && e.p === 0 && e.kind === 'rapid')).toBe(true);
    expect(p.specCd).toBe(SPECIALS.rapid.cooldown);
    expect(run(w, 30, press(0)).some((e) => e.type === 'special')).toBe(false);
    run(w, steps(SPECIALS.rapid.cooldown), () => IDLE);
    expect(p.specCd).toBe(0);
    // the brake (the quick turn's key) changes nothing either
    const h = p.s.heading;
    run(w, 30, (_, i) => (i === 0 ? { ...IDLE, brk: true } : IDLE));
    expect(p.s.heading).toBe(h);
  });

  it('gives each of the twelve ships a special of its own', () => {
    const ids = DUEL_SHIPS.map((d) => d.special);
    expect(new Set(ids).size).toBe(12);
    for (const d of DUEL_SHIPS) expect(SPECIALS[d.special].cooldown).toBeGreaterThan(0);
  });

  it('scans a hidden ship into sight, and cloaks one out of it until it fires', () => {
    const [w, p, q] = facing('c_enforcer', 'o_ambush', 120);
    // the ambusher cloaks: the enforcer can't see it, even in the open
    run(w, 3, press(1));
    expect(q.hidden).toBeGreaterThan(0);
    // the enforcer scans: seen again for the scan's length
    const ev = run(w, 2, press(0));
    expect(ev.some((e) => e.type === 'scanHit' && e.p === 1)).toBe(true);
    expect(q.hidden).toBe(0);
    // a shot ends the cloak at once
    const [w2, , r] = facing('c_patrol', 'o_ambush', 120);
    run(w2, 3, press(1));
    expect(r.hidden).toBeGreaterThan(0);
    run(w2, 2, (_, i) => (i === 1 ? { ...IDLE, fire: true } : IDLE));
    expect(r.specT).toBe(0);
    expect(r.hidden).toBe(0);
  });

  it('hides a ship in its own smoke, and blocks sight through the cloud', () => {
    const [w, p, q] = facing('o_shade', 'c_patrol', 60);
    run(w, 3, press(0));
    expect(match(w).smokes.length).toBe(1);
    expect(p.hidden).toBeGreaterThan(0);
    expect(w.clear(q.s.x, q.s.z, p.s.x - 60, p.s.z)).toBe(false);
    run(w, steps(SPECIALS.smoke.lasts) + 2, () => IDLE);
    expect(match(w).smokes.length).toBe(0);
  });

  it('webs a ship it hits: slow, and no boost', () => {
    const [w, , q] = facing('t_weaver', 'c_patrol', 40);
    const ev = run(w, steps(1), press(0));
    expect(ev.some((e) => e.type === 'webbed' && e.p === 1)).toBe(true);
    expect(q.slowT).toBeGreaterThan(0);
    run(w, steps(1), (_, i) => (i === 1 ? { ...IDLE, thrust: 1, boost: true } : IDLE));
    expect(q.boosting).toBe(false);
    const top = Math.hypot(q.s.vx, q.s.vz);
    expect(top).toBeLessThan(15);
  });

  it('stops shots from the front with a shield wall, mends a hull, empties the rack in a salvo, dashes ahead', () => {
    const [w, p, q] = facing('c_cruiser', 'c_patrol', 40);
    run(w, 1, press(0));
    const before = p.hull + p.shield;
    run(w, steps(1.5), (_, i) => (i === 1 ? { ...IDLE, fire: true } : IDLE));
    expect(p.hull + p.shield).toBe(before);
    const [w2, m] = facing('t_mote', 't_mote');
    m.hull = duelShip('t_mote').hull * 0.3; m.shield = 0;
    run(w2, 1, press(0));
    expect(m.hull).toBeCloseTo(duelShip('t_mote').hull * (0.3 + 1 / 3), 3);
    expect(m.shield).toBe(duelShip('t_mote').shield);
    const [w3, s] = facing('g_striker', 'c_patrol', 80);
    const n = s.arms.rack, t0 = s.torps.length;
    run(w3, 1, press(0));
    expect(s.arms.rack).toBe(0);
    expect(s.torps.length - t0).toBe(n);
    const [w4, d] = facing('g_interceptor', 'c_patrol', 80);
    const x0 = d.s.x;
    run(w4, 1, press(0));
    expect(d.s.x - x0).toBeGreaterThan(20);
    void q;
  });

  it('puts a loud ship out of sight on the radar as a rough contact, and leaves a quiet one off it', () => {
    const [w, p, q] = facing('c_patrol', 'c_patrol', 40);
    // far apart, a big rock between: out of sight
    const rock = [...w.arena.rocks].sort((r, o) => o.r - r.r)[0]!;
    const park = (s: DuelPlayer, x: number, vx: number) => { s.s.x = x; s.s.z = rock.z; s.s.vx = vx; s.s.vz = 0; };
    park(p, rock.x - rock.r - 30, 0); park(q, rock.x + rock.r + 30, 0);
    run(w, steps(RADAR.every) + 2, () => IDLE);
    expect(q.hidden).toBeGreaterThan(0);
    expect(q.ping).toBe(0);
    // flat out: heard on the next sweep, somewhere near
    const ev = run(w, steps(RADAR.every) + 2, (_, i) => (i === 1 ? { ...IDLE, thrust: 1, boost: true } : IDLE));
    const ping = ev.find((e) => e.type === 'ping' && e.p === 1);
    expect(ping).toBeDefined();
    expect(q.known).toBeLessThan(RADAR.every + 0.1);
    expect(Math.hypot(q.lastX - q.s.x, q.lastZ - q.s.z)).toBeLessThan(RADAR.blur + 15 * RADAR.every);
  });

  it('hides a ship in dust from all but a ship right alongside, and lays the dust in mirror pairs', () => {
    const w = pilots(23, 'g_striker', 'g_striker');
    const cl = w.arena.clouds!;
    expect(cl.length).toBe(duelMap(w.arena.map ?? 0).clouds.length * 2);
    for (const c of cl) expect(cl.some((o) => o.x === -c.x && o.z === -c.z)).toBe(true);
    run(w, 2, () => ({ ...IDLE, pick: pickCode('g_striker'), ready: true }));
    run(w, steps(MATCH.countFor) + 5, () => IDLE);
    const [a, b] = w.state.players as [DuelPlayer, DuelPlayer];
    const c = [...cl].sort((x, y) => y.r - x.r)[0]!;
    a.s.x = c.x; a.s.z = c.z; a.s.vx = a.s.vz = 0;
    b.s.x = c.x + c.r + 10; b.s.z = c.z; b.s.vx = b.s.vz = 0;
    run(w, 3, () => IDLE);
    expect(a.hidden).toBeGreaterThan(0);
    expect(b.hidden).toBe(0);
    b.s.x = c.x + DUST.close - 6;
    run(w, 3, () => IDLE);
    expect(a.hidden).toBe(0);
  });

  it('drops supplies on the map’s drop points during the fight, and taking them is loud', () => {
    const w = pilots(24, 'g_striker', 'g_striker');
    run(w, 2, () => ({ ...IDLE, pick: pickCode('g_striker'), ready: true }));
    run(w, steps(MATCH.countFor) + 5, () => IDLE);
    expect(w.state.cell).toBeNull();
    const ev = run(w, steps(DUEL_DROP.first) + 5, () => IDLE);
    const drop = ev.find((e) => e.type === 'cell');
    expect(drop).toBeDefined();
    const cell = w.state.cell!;
    expect(w.arena.drops!.some(([x, z]) => x === cell.x && z === cell.z)).toBe(true);
    const p = w.state.players[0]!;
    p.s.x = cell.x; p.s.z = cell.z; p.s.vx = p.s.vz = 0;
    const got = run(w, 2, () => IDLE);
    expect(got.some((e) => e.type === 'cellTaken' && e.p === 0)).toBe(true);
    expect(w.state.cell).toBeNull();
    expect(p.loud).toBeGreaterThan(0);
  });

  it('plays each match on the next map, every map mirrored with its gates paired', () => {
    for (let k = 0; k < DUEL_MAPS.length; k++) {
      const w = bots(k);
      expect(w.arena.map).toBe(k);
      const ws = w.arena.warps!;
      expect(ws.length).toBe(DUEL_MAPS[k]!.gates.length * 2);
      for (const g of ws) {
        expect(ws[g.to]!.to).toBe(ws.indexOf(g));
        // each gate's twin is a gate facing the other way
        expect(ws.some((o) => o.x === -g.x && o.z === -g.z && Math.abs(Math.cos(o.face) + Math.cos(g.face)) < 1e-9 && Math.abs(Math.sin(o.face) + Math.sin(g.face)) < 1e-9)).toBe(true);
        // and no rock in its throat
        expect(w.arena.rocks.every((r) => Math.hypot(r.x - g.x, r.z - g.z) > r.r + WARP.throat)).toBe(true);
      }
    }
    // a whole match between bots, then the rematch: the next map
    const w = bots(1);
    run(w, steps(30), undefined, (x) => x.state.match!.phase === 'fight');
    match(w).wins = [2, 0];
    w.state.players[w.corners()[1]]!.alive = false;
    run(w, steps(MATCH.endFor + 2), undefined, (x) => x.state.match!.phase === 'done');
    expect(match(w).phase).toBe('done');
    run(w, 3);
    expect(match(w).map).toBe(2);
    expect(w.arena.map).toBe(2);
  });

  it('takes a ship in through one gate’s face and out of the other’s, going the way it faces, at the same speed', () => {
    const w = pilots(1, 'g_striker', 'g_striker');
    run(w, 2, () => ({ ...IDLE, pick: pickCode('g_striker'), ready: true }));
    run(w, steps(MATCH.countFor) + 5, () => IDLE);
    const [g, o] = [w.arena.warps![0]!, w.arena.warps![w.arena.warps![0]!.to]!];
    const p = w.state.players[0]!, nx = Math.cos(g.face), nz = -Math.sin(g.face);
    // in front of the face, flying into it
    p.s.x = g.x + nx * 1.5; p.s.z = g.z + nz * 1.5; p.s.vx = -nx * 30; p.s.vz = -nz * 30; p.s.heading = Math.atan2(nz, -nx);
    const ev = run(w, 2, () => IDLE);
    expect(ev.some((e) => e.type === 'warp' && e.p === 0)).toBe(true);
    expect(Math.hypot(p.s.x - o.x, p.s.z - o.z)).toBeLessThan(WARP.out + 2);
    const ox = Math.cos(o.face), oz = -Math.sin(o.face);
    expect((p.s.vx * ox + p.s.vz * oz) / Math.hypot(p.s.vx, p.s.vz)).toBeGreaterThan(0.99);
    expect(Math.hypot(p.s.vx, p.s.vz)).toBeGreaterThan(25);
    expect(p.loud).toBeGreaterThan(0);
    // not straight back through
    expect(run(w, 20, () => IDLE).some((e) => e.type === 'warp')).toBe(false);
  });

  it('walls Twin Fields apart but for a narrow pass in the middle', () => {
    const k = DUEL_MAPS.findIndex((m) => m.id === 'split');
    const w = bots(k);
    expect(w.arena.split).toBe(true);
    for (let z = -260; z <= 260; z += 20) if (Math.abs(z) > 20) expect(w.clear(-40, z, 40, z)).toBe(false);
    expect(w.clear(-40, 0, 40, 0)).toBe(true);
  });

  it('packs the pick and the lock into the controls', () => {
    for (const s of DUEL_SHIPS) expect(pickedShip(pickCode(s.id))).toBe(s.id);
    expect(pickedShip(0)).toBeNull();
    const c: DuelControls = { ...IDLE, turn: 0.5, fire: true, pick: pickCode('t_weaver'), ready: true, boost: true };
    const back = unpackControls(packControls(c));
    expect(back.pick).toBe(pickCode('t_weaver'));
    expect(back.ready).toBe(true);
    expect(back.boost).toBe(true);
    expect(back.fire).toBe(true);
    expect(unpackControls(packControls(IDLE))).toMatchObject({ pick: 0, ready: false });
  });
});

// two devices over a fake room, as tests/rollback.test.ts: every message a few steps late, in order
class Room {
  private readonly q = new Map<number, Array<{ at: number; m: NetMsg }>>();
  now = 0;
  private readonly r: Rng;
  constructor(private readonly lag: number, private readonly jitter: number, seed: number) { this.r = new Rng(seed); }
  open(seat: number): void { this.q.set(seat, []); }
  send = (from: number) => (m: NetMsg): void => {
    for (const [seat, box] of this.q) {
      if (seat === from) continue;
      const last = box.length ? box[box.length - 1]!.at : 0;
      box.push({ at: Math.max(last, this.now + this.lag + Math.floor(this.r.next() * (this.jitter + 1))), m: structuredClone(m) });
    }
  };
  deliver(seat: number, rb: Rollback): void {
    const box = this.q.get(seat);
    while (box?.length && box[0]!.at <= this.now) rb.receive(box.shift()!.m);
  }
}

/** A pilot as the app is: picks a ship (a different one each round) and locks it in, flies as the bot, always wants
 *  another match. */
function pilot(seat: number, w: DuelWorld): DuelControls {
  const m = w.state.match!;
  if (m.phase === 'pick') return { ...IDLE, pick: ((seat * 5 + m.round * 7) % DUEL_SHIPS.length) + 1, ready: true };
  if (m.phase === 'done') return { ...IDLE, ready: true };
  if (m.phase === 'count') return IDLE;
  return botControls(w.state, w.arena, seat);
}

describe('the Duel online', () => {
  it('two devices play rounds with picks over a laggy room and stay in step', () => {
    const room = new Room(5, 4, 21);
    room.open(0); room.open(1);
    const ships: DuelShipId[] = ['c_patrol', 'g_striker'];
    const a = new Rollback(31, ships, 0, room.send(0), { fill: 1, mode: 'duel' });
    const b = new Rollback(31, ships, 1, room.send(1), { fill: 1, mode: 'duel' });
    const N = steps(240);
    for (let t = 0; a.confirmed < N || b.confirmed < N; t++) {
      room.deliver(0, a); room.deliver(1, b);
      if (a.frame < N) a.tick(pilot(0, a.world)); else a.flush();
      if (b.frame < N) b.tick(pilot(1, b.world)); else b.flush();
      room.now++;
      if (t > 20 * N) throw new Error('stuck');
    }
    expect(a.desync).toBeNull();
    expect(b.desync).toBeNull();
    expect(a.world.checksum()).toBe(b.world.checksum());
    const m = a.world.state.match!;
    // rounds were fought, each in the ships the pilots picked for it, and no bot came in
    expect(m.round + m.series[0] + m.series[1]).toBeGreaterThan(1);
    const picked = (seat: number, round: number) => DUEL_SHIPS[(seat * 5 + round * 7) % DUEL_SHIPS.length]!.id;
    const round = m.phase === 'pick' ? m.round - 1 : m.round;
    if (round >= 1) expect(a.world.state.players.slice(0, 2).map((p) => p!.ship)).toEqual([picked(0, round), picked(1, round)]);
    expect(a.world.state.players.slice(2).every((p) => !p)).toBe(true);
  }, 60_000);
});

class Fake implements Sock {
  got: Array<Record<string, unknown>> = [];
  closed = false;
  send(d: string): void { this.got.push(JSON.parse(d) as Record<string, unknown>); }
  close(): void { this.closed = true; }
  last(t: string): Record<string, unknown> | undefined { return [...this.got].reverse().find((m) => m.t === t); }
}

describe('a Duel’s room', () => {
  it('takes two, one a corner, then says full', () => {
    const a = new ArenaCore(() => 1000);
    const x = new Fake(), y = new Fake(), z = new Fake();
    a.message(x, JSON.stringify({ t: 'join', army: 'gutter', settings: { fill: 1, goal: 25, mode: 'duel' } }));
    expect(x.last('start')).toMatchObject({ mode: 'duel' });
    expect(a.status()).toMatchObject({ pilots: 1, max: 2, sideMax: 1, mode: 'duel', sides: [1, 0] });
    a.message(y, JSON.stringify({ t: 'join', army: 'gutter' }));
    expect(y.last('seat')?.seat).toBe(1);
    expect(a.status()).toMatchObject({ pilots: 2, sides: [1, 1] });
    a.message(z, JSON.stringify({ t: 'join', army: 'office' }));
    expect(z.last('full')?.max).toBe(2);
    expect(z.closed).toBe(true);
  });
});
