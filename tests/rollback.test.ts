import { describe, expect, it } from 'vitest';
import type { DuelShipId } from '../src/content/duel';
import type { FlightControls } from '../src/sim/controls';
import { botControls } from '../src/sim/duel/bot';
import { decode, encode, IDLE_IN, packControls, QUIT, Rollback, unpackControls, type NetMsg } from '../src/sim/duel/rollback';
import { DuelWorld } from '../src/sim/duel/world';
import { Rng } from '../src/sim/rng';

// Devices over a fake room: every message reaches every other device `lag` steps later, give or take `jitter`, in
// order per receiver (a WebSocket keeps order). Like the real room it remembers the last step of each seat's controls
// it has passed on, names join steps past them, and quits a seat on its behalf.

/** A player who changes what they do every 10 to 40 steps, the same whatever the world looks like. */
function pattern(seed: number): (f: number) => FlightControls {
  const plan: FlightControls[] = [];
  const r = new Rng(seed);
  while (plan.length < 6000) {
    const c: FlightControls = { turn: r.range(-1, 1), thrust: r.next(), roll: false, brk: false, rollDir: 0, fire: r.next() < 0.6, torpedo: r.next() < 0.1 };
    const n = 10 + Math.floor(r.next() * 30);
    for (let k = 0; k < n; k++) plan.push({ ...c, roll: k === 0 && r.next() < 0.15, brk: k === 0 && r.next() < 0.05 });
  }
  return (f) => plan[f]!;
}

class FakeRoom {
  private readonly q = new Map<number, Array<{ at: number; m: NetMsg }>>();
  readonly last = new Map<number, number>();
  now = 0;
  private readonly r: Rng;
  constructor(private readonly lag: number, private readonly jitter: number, seed: number) { this.r = new Rng(seed); }
  /** A device in a seat gets a mailbox. */
  open(seat: number): void { this.q.set(seat, []); }
  close(seat: number): void { this.q.delete(seat); }
  send = (from: number) => (m: NetMsg): void => {
    if (m.t === 'in' && m.i.length) this.last.set(from, Math.max(this.last.get(from) ?? -1, m.f + m.i.length - 1));
    for (const [seat, box] of this.q) if (seat !== from) this.put(box, m);
  };
  /** To everyone, from the room itself. */
  broadcast(m: NetMsg): void { for (const box of this.q.values()) this.put(box, m); }
  private put(box: Array<{ at: number; m: NetMsg }>, m: NetMsg): void {
    const last = box.length ? box[box.length - 1]!.at : 0;
    box.push({ at: Math.max(last, this.now + this.lag + Math.floor(this.r.next() * (this.jitter + 1))), m: structuredClone(m) });
  }
  deliver(seat: number, rb: Rollback): void {
    const box = this.q.get(seat);
    while (box?.length && box[0]!.at <= this.now) rb.receive(box.shift()!.m);
  }
  /** The step a newcomer joins at: past every control passed on so far. */
  joinStep(): number { let m = 0; for (const v of this.last.values()) m = Math.max(m, v); return m + 8; }
}

const idle = unpackControls(IDLE_IN);

describe('duel rollback', () => {
  it('packs controls losslessly once packed', () => {
    const c: FlightControls = { turn: -0.37, thrust: 0.81, roll: true, brk: false, rollDir: -1, fire: true, torpedo: true };
    const once = unpackControls(packControls(c));
    expect(unpackControls(packControls(once))).toEqual(once);
    expect(once.rollDir).toBe(-1);
    expect(once.roll && once.fire && once.torpedo && !once.brk).toBe(true);
  });

  it('sends a state with -0 and the infinities exactly', () => {
    const v = { a: -0, b: Infinity, c: -Infinity, d: 0.1 + 0.2, e: [1e-300, -5e-324] };
    const back = decode(encode(v)) as typeof v;
    expect(Object.is(back.a, -0)).toBe(true);
    expect(back.b).toBe(Infinity);
    expect(back.c).toBe(-Infinity);
    expect(back.d).toBe(0.1 + 0.2);
    expect(back.e).toEqual(v.e);
  });

  for (const [lag, jitter] of [[0, 0], [4, 2], [9, 6]] as const) {
    it(`two devices ${lag}±${jitter} steps apart end in the same bits as lockstep`, () => {
      const seed = 4242, ships: DuelShipId[] = ['c_patrol', 'c_cruiser'];
      const pa = pattern(1), pb = pattern(2);
      const room = new FakeRoom(lag, jitter, 7);
      room.open(0); room.open(1);
      const a = new Rollback(seed, ships, 0, room.send(0));
      const b = new Rollback(seed, ships, 1, room.send(1));
      const N = 1200;
      for (let t = 0; a.confirmed < N || b.confirmed < N; t++) {
        room.deliver(0, a); room.deliver(1, b);
        if (a.frame < N) a.tick(pa(a.frame)); else a.flush();
        if (b.frame < N) b.tick(pb(b.frame)); else b.flush();
        room.now++;
        if (t > 20 * N) throw new Error('stuck');
      }
      expect(a.desync).toBeNull();
      expect(b.desync).toBeNull();
      // the reference: one world, the same controls, the same delay
      const ref = new DuelWorld(seed, ships);
      for (let f = 0; f < N; f++) {
        const ca = f < a.delay ? idle : unpackControls(packControls(pa(f - a.delay)));
        const cb = f < b.delay ? idle : unpackControls(packControls(pb(f - b.delay)));
        ref.step([ca, cb]);
      }
      expect(a.world.checksum()).toBe(ref.checksum());
      expect(b.world.checksum()).toBe(ref.checksum());
      if (lag > 0) expect(a.rewinds + b.rewinds).toBeGreaterThan(0);
    });
  }

  it('six devices with bots stay in step', () => {
    const ships: DuelShipId[] = ['c_patrol', 'g_interceptor', 'g_striker', 'c_cruiser', 'o_plasma', 'g_hunter'];
    const room = new FakeRoom(5, 5, 9);
    const rbs = ships.map((_, s) => { room.open(s); return new Rollback(77, ships, s, room.send(s)); });
    // 40 s: long enough on the long field for the two sides to meet
    const N = 2400;
    for (let t = 0; rbs.some((r) => r.confirmed < N); t++) {
      rbs.forEach((r, s) => room.deliver(s, r));
      rbs.forEach((r) => { if (r.frame < N) r.tick(botControls(r.world.state, r.world.arena, r.me)); else r.flush(); });
      room.now++;
      if (t > 20 * N) throw new Error('stuck');
    }
    const sum = rbs[0]!.world.checksum();
    for (const r of rbs) { expect(r.desync).toBeNull(); expect(r.world.checksum()).toBe(sum); }
    const kills = rbs[0]!.world.state.players.reduce((n, p) => n + (p?.kills ?? 0), 0);
    expect(kills).toBeGreaterThan(1);
  }, 120_000);

  it('a pilot leaves, another goes silent and is quit by the room, a newcomer drops in, bots come and go: all agree', () => {
    const ships: Array<DuelShipId | null> = ['c_patrol', 'g_interceptor', 'g_striker', null, null, null];
    const room = new FakeRoom(4, 3, 11);
    const devs = new Map<number, Rollback>();
    for (const s of [0, 1, 2]) { room.open(s); devs.set(s, new Rollback(99, ships, s, room.send(s), { fill: 3 })); }
    const plans = [pattern(1), pattern(2), pattern(3), pattern(4)];
    const N = 2400;
    let newcomer: Rollback | null = null, silentFrom = -1;
    for (let t = 0; t < 40 * N; t++) {
      for (const [s, r] of devs) room.deliver(s, r);
      // seat 2 leaves by its own hand at step 500
      const two = devs.get(2);
      if (two && two.frame >= 500) { two.tick(plans[2]!(two.frame), true); room.close(2); devs.delete(2); }
      // seat 1 goes silent at step 900; 60 steps later the room quits it on its behalf
      const one = devs.get(1);
      if (one && one.frame >= 900) { room.close(1); devs.delete(1); silentFrom = room.now; }
      if (silentFrom >= 0 && room.now === silentFrom + 60) {
        const last = room.last.get(1)!;
        room.broadcast({ t: 'in', s: 1, f: last + 1, i: [IDLE_IN | QUIT], ack: [], fr: 0, adv: [], room: true });
      }
      // a newcomer takes seat 3 at step ~1200: the room names the step, seat 0 hands over
      const zero = devs.get(0)!;
      if (!newcomer && zero.frame >= 1200) {
        const f = room.joinStep();
        room.broadcast({ t: 'join', seat: 3, ship: 'g_hunter', f });
        room.open(3);
        // the hand-over comes from a device that has heard of the join (it is in its box behind the controls)
        while (!(zero as unknown as { joins: Map<number, unknown> }).joins.has(f)) { room.now++; room.deliver(0, zero); }
        newcomer = new Rollback(0, [], 3, room.send(3), {}, zero.handover());
        devs.set(3, newcomer);
        newcomer.catchUp();
      }
      for (const [s, r] of devs) {
        if (r.frame < N) r.tick(plans[s]!(r.frame)); else r.flush();
      }
      room.now++;
      if ([...devs.values()].every((r) => r.confirmed >= N)) break;
    }
    const zero = devs.get(0)!, three = devs.get(3)!;
    expect(zero.confirmed).toBeGreaterThanOrEqual(N);
    expect(three.confirmed).toBeGreaterThanOrEqual(N);
    expect(zero.desync).toBeNull();
    expect(three.desync).toBeNull();
    expect(zero.world.checksum()).toBe(three.world.checksum());
    // two pilots left, one a side, each side kept at three ships: two bots a side
    expect(zero.world.seats).toEqual([0, 3, 8, 9, 12, 13]);
  }, 60_000);

  it('notices a desync', () => {
    const room = new FakeRoom(2, 0, 3);
    room.open(0); room.open(1);
    const a = new Rollback(5, ['c_patrol', 'c_patrol'], 0, room.send(0), { sumEvery: 30 });
    const b = new Rollback(5, ['c_patrol', 'c_patrol'], 1, room.send(1), { sumEvery: 30 });
    for (let t = 0; t < 200; t++) {
      room.deliver(0, a); room.deliver(1, b);
      if (t === 50) {
        // one bit off on one device, in the live state and every state it could rewind to
        b.world.state.players[0]!.s.x += 1e-9;
        for (const snap of (b as unknown as { snaps: Map<number, { players: Array<{ s: { x: number } } | null> }> }).snaps.values()) snap.players[0]!.s.x += 1e-9;
      }
      a.tick(pattern(1)(t)); b.tick(pattern(2)(t));
      room.now++;
    }
    expect(a.desync ?? b.desync).not.toBeNull();
  });
});
