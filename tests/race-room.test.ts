import { describe, expect, it } from 'vitest';
import type { DuelShipId } from '../src/content/duel';
import { ROOM, TRACKS } from '../src/content/race';
import { Rollback, type NetMsg } from '../src/sim/duel/rollback';
import type { DuelControls } from '../src/sim/duel/world';
import { raceBot } from '../src/sim/race/bot';
import { IDLE_RACE } from '../src/sim/race/drive';
import { lobbyControls, raceToDuel, RaceRoom, trackOf, type RoomState } from '../src/sim/race/room';
import { Rng } from '../src/sim/rng';
import { ArenaCore, RACE_SILENT_MS, SILENT_MS, type Sock } from '../worker/duel';

// Two devices race online through the Duel's rollback over a fake room (as tests/rollback.test.ts): every message
// arrives `lag` steps later, give or take `jitter`, in order. Each device's pilot is a bot reading its own device's
// guess of the race, so the controls differ from what lockstep would give, but every device must end in the same bits.

class FakeRoom {
  private readonly q = new Map<number, Array<{ at: number; m: NetMsg }>>();
  readonly last = new Map<number, number>();
  now = 0;
  private readonly r: Rng;
  constructor(private readonly lag: number, private readonly jitter: number, seed: number) { this.r = new Rng(seed); }
  open(seat: number): void { this.q.set(seat, []); }
  close(seat: number): void { this.q.delete(seat); }
  send = (from: number) => (m: NetMsg): void => {
    if (m.t === 'in' && m.i.length) this.last.set(from, Math.max(this.last.get(from) ?? -1, m.f + m.i.length - 1));
    for (const [seat, box] of this.q) if (seat !== from) this.put(box, m);
  };
  broadcast(m: NetMsg): void { for (const box of this.q.values()) this.put(box, m); }
  private put(box: Array<{ at: number; m: NetMsg }>, m: NetMsg): void {
    const last = box.length ? box[box.length - 1]!.at : 0;
    box.push({ at: Math.max(last, this.now + this.lag + Math.floor(this.r.next() * (this.jitter + 1))), m: structuredClone(m) });
  }
  deliver(seat: number, rb: Rollback<RaceRoom>): void {
    const box = this.q.get(seat);
    while (box?.length && box[0]!.at <= this.now) rb.receive(box.shift()!.m);
  }
  joinStep(): number { let m = 0; for (const v of this.last.values()) m = Math.max(m, v); return m + 8; }
}

const make = (o: { track?: (typeof TRACKS)[number]['id']; bots?: number } = {}) =>
  (seed: number, ships: ReadonlyArray<DuelShipId | null>, state?: RoomState): RaceRoom => new RaceRoom(seed, ships, state, o);

/** A pilot: in the lobby shows its ship and is ready after `readyAt` steps there; in a race a bot flies for it. */
function pilot(seat: number, ship: DuelShipId, readyAt = 30): (rb: Rollback<RaceRoom>) => DuelControls {
  let inLobby = 0;
  return (rb) => {
    const room = rb.world, st = room.state;
    if (st.phase === 'lobby') return lobbyControls(ship, ++inLobby >= readyAt);
    inLobby = 0;
    const w = room.race!;
    if (w.state.phase === 'count') return raceToDuel({ ...IDLE_RACE, thrust: w.state.t < 0.3 ? 1 : 0 });
    return raceToDuel(raceBot(w.state, w.track, seat));
  };
}

describe('race room online', () => {
  it('the host picks the track and the bots; ships and ready travel in the controls', () => {
    const room = new RaceRoom(5, ['c_patrol', null]);
    expect(room.state.phase).toBe('lobby');
    room.step([lobbyControls('t_mote', false, 'gates', 2), null]);
    expect(room.state.track).toBe('gates');
    expect(room.state.bots).toBe(2);
    expect(room.state.seats[0]!.ship).toBe('t_mote');
    // alone, ready starts at once: one pilot and two bots on the grid
    room.step([lobbyControls('t_mote', true), null]);
    expect(room.state.phase).toBe('race');
    expect(room.race!.state.racers.filter(Boolean).length).toBe(3);
    expect(room.race!.track.def.id).toBe('gates');
  });

  it('with two in the lobby, one ready starts the race after the wait', () => {
    const room = new RaceRoom(6, ['c_patrol', 'g_hunter']);
    let n = 0;
    while (room.state.phase === 'lobby' && n++ < 60 * 30) room.step([lobbyControls('c_patrol', true), lobbyControls('g_hunter', false)]);
    expect(room.state.phase).toBe('race');
    expect(n / 60).toBeCloseTo(ROOM.wait, 0);
  });

  for (const [lag, jitter] of [[3, 2], [8, 5]] as const) {
    it(`two devices ${lag}±${jitter} steps apart race twice and agree to the bit`, () => {
      const ships: DuelShipId[] = ['g_striker', 'o_shade'];
      const net = new FakeRoom(lag, jitter, 3);
      const devs = ships.map((_, s) => { net.open(s); return new Rollback<RaceRoom>(77, ships, s, net.send(s), { world: make({ track: 'kellern', bots: 2 }) }); });
      const pilots = ships.map((sh, s) => pilot(s, sh, 20 + s * 15));
      let races = 0;
      for (let t = 0; t < 60 * 60 * 12 && races < 2; t++) {
        devs.forEach((rb, s) => net.deliver(s, rb));
        devs.forEach((rb, s) => rb.tick(pilots[s]!(rb)));
        for (const e of devs[0]!.events) if (e.type === 'lobby') races++;
        devs.forEach((rb) => { rb.events.length = 0; });
        net.now++;
      }
      // settle: both catch up to the same confirmed step
      for (let k = 0; k < 200; k++) { devs.forEach((rb, s) => net.deliver(s, rb)); devs.forEach((rb) => rb.flush()); net.now++; }
      const [a, b] = devs as [Rollback<RaceRoom>, Rollback<RaceRoom>];
      expect(races).toBe(2);
      expect(a.desync).toBeNull();
      expect(b.desync).toBeNull();
      expect(a.world.state.races).toBe(2);
      // two races between them: two wins shared out, the track moved on twice (Kellern, Lantern Mile, Drift Belt)
      expect(a.world.state.seats[0]!.won + a.world.state.seats[1]!.won).toBe(2);
      expect(a.world.state.track).toBe('belt');
      expect(a.world.state.last!.rows.length).toBe(4);
      expect(a.rewinds).toBeGreaterThan(0);
    }, 240_000);
  }

  it('a pilot who comes in during a race watches it and races the next; one who leaves hands their ship to a bot', () => {
    const net = new FakeRoom(4, 3, 9);
    net.open(0);
    const host = new Rollback<RaceRoom>(31, ['c_enforcer', null], 0, net.send(0), { world: make({ track: 'belt', bots: 4 }) });
    const devs = new Map<number, Rollback<RaceRoom>>([[0, host]]);
    const pilots = [pilot(0, 'c_enforcer', 10), pilot(1, 't_weaver', 10)];
    let guest: Rollback<RaceRoom> | null = null, watched = false, left = false;
    for (let t = 0; t < 60 * 60 * 10; t++) {
      for (const [s, r] of devs) net.deliver(s, r);
      const st = host.world.state;
      // the guest comes in a while into the host's first race
      if (!guest && st.phase === 'race' && st.race!.clock > 20) {
        const f = net.joinStep();
        net.broadcast({ t: 'join', seat: 1, ship: 'c_patrol', f });
        net.open(1);
        while (!(host as unknown as { joins: Map<number, unknown> }).joins.has(f)) { net.now++; net.deliver(0, host); }
        guest = new Rollback<RaceRoom>(0, [], 1, net.send(1), { world: make() }, host.handover());
        devs.set(1, guest);
        guest.catchUp();
      }
      if (guest && st.phase === 'race' && st.races === 1 && st.seats[1] && !st.seats[1].racing) watched = true;
      // in the second race the host leaves a while in
      if (guest && st.phase === 'race' && st.races === 2 && st.race!.clock > 15 && !left) {
        host.tick(pilots[0]!(host), true);
        net.close(0); devs.delete(0); left = true;
        continue;
      }
      for (const [s, r] of devs) r.tick(pilots[s]!(r));
      for (const r of devs.values()) r.events.length = 0;
      net.now++;
      if (left && guest!.world.state.phase === 'lobby') break;
    }
    expect(watched).toBe(true);
    expect(left).toBe(true);
    const g = guest!.world.state;
    expect(g.phase).toBe('lobby');
    expect(g.seats[0]).toBeNull();
    // the host's ship finished the race with a bot at the stick
    expect(g.last!.rows.find((r) => r.seat === 0)!.bot).toBe(true);
    expect(g.last!.rows.find((r) => r.seat === 1)!.bot).toBe(false);
    expect(guest!.desync).toBeNull();
  }, 240_000);

  it('tracks are built once and kept', () => {
    expect(trackOf('kellern')).toBe(trackOf('kellern'));
  });

  it('a race room waits longer than a duel for a device that has gone quiet (its race view is built mid-room)', () => {
    let now = 1000;
    const a = new ArenaCore(() => now);
    a.silentMs = RACE_SILENT_MS;
    const heard: string[] = [];
    const sock = (got: string[]): Sock => ({ send: (d: string) => { got.push(JSON.parse(d).t as string); }, close: () => undefined });
    const x = sock(heard), y = sock([]);
    a.message(x, JSON.stringify({ t: 'join', army: 'gutter', settings: { mode: 'duel' } }));
    a.message(y, JSON.stringify({ t: 'join', army: 'gutter', settings: { mode: 'duel' } }));
    a.message(x, JSON.stringify({ t: 'snap', to: 1, data: '{}' }));
    a.message(x, JSON.stringify({ t: 'in', f: 2, i: [5], ack: [], fr: 0, adv: [] }));
    a.message(y, JSON.stringify({ t: 'in', f: 20, i: [5], ack: [], fr: 0, adv: [] }));
    // x builds its race view (a phone compiling shaders) for longer than a duel allows; y keeps sending
    const wait = (ms: number): void => {
      for (let k = 0; k < ms; k += 500) { now += 500; a.message(y, JSON.stringify({ t: 'in', f: 21 + now / 500, i: [5], ack: [], fr: 0, adv: [] })); a.sweep(); }
    };
    wait(SILENT_MS + 1000);
    expect(heard).not.toContain('dropped');
    wait(RACE_SILENT_MS - SILENT_MS);
    expect(RACE_SILENT_MS).toBeGreaterThan(SILENT_MS);
    expect(heard).toContain('dropped');
    expect(a.pilots).toBe(1);
  });
});
