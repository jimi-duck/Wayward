import { describe, expect, it } from 'vitest';
import { CODE, COUNTDOWN_MS, HOLD_MS, LobbyCore, newCode, RoomCore, SILENT_MS, type Sock } from '../worker/duel';

class Fake implements Sock {
  got: Array<Record<string, unknown>> = [];
  closed = false;
  send(d: string): void { this.got.push(JSON.parse(d) as Record<string, unknown>); }
  close(): void { this.closed = true; }
  last(t: string): Record<string, unknown> | undefined { return [...this.got].reverse().find((m) => m.t === t); }
  all(t: string): Array<Record<string, unknown>> { return this.got.filter((m) => m.t === t); }
}

const msg = (o: object): string => JSON.stringify(o);

function room(n: number) {
  let now = 1000;
  const r = new RoomCore(() => now);
  const socks = Array.from({ length: n }, () => new Fake());
  socks.forEach((s, i) => r.message(s, msg({ t: 'join', ship: i === 0 ? 'lancer' : 'scout' })));
  return { r, socks, tick: (ms: number) => { now += ms; r.sweep(); } };
}

describe('duel rooms', () => {
  it('seats up to six, then says full', () => {
    const { r, socks } = room(6);
    socks.forEach((s, i) => expect(s.last('seat')?.seat).toBe(i));
    const late = new Fake();
    r.message(late, msg({ t: 'join' }));
    expect(late.last('full')).toBeDefined();
  });

  it('starts at once when everyone is ready, after a countdown when some are not', () => {
    const a = room(2);
    a.r.message(a.socks[0]!, msg({ t: 'ready', on: true }));
    expect(a.socks[0]!.last('start')).toBeUndefined();
    a.r.message(a.socks[1]!, msg({ t: 'ready', on: true }));
    const s = a.socks[0]!.last('start')!;
    expect(s.ships).toEqual(['lancer', 'scout', null, null, null, null]);
    expect(a.socks[1]!.last('start')!.seed).toBe(s.seed);

    const b = room(3);
    b.r.message(b.socks[0]!, msg({ t: 'ready', on: true }));
    b.r.message(b.socks[1]!, msg({ t: 'ready', on: true }));
    expect(b.socks[0]!.last('start')).toBeUndefined();
    expect(Number(b.socks[2]!.last('lobby')!.startIn)).toBeGreaterThan(0);
    b.tick(COUNTDOWN_MS);
    expect(b.socks[0]!.last('start')!.ships).toEqual(['lancer', 'scout', null, null, null, null]);
    expect(b.socks[2]!.last('start')).toBeUndefined();
  });

  it('relays controls stamped with the sender seat, only among pilots in the fight', () => {
    const { r, socks } = room(3);
    r.message(socks[0]!, msg({ t: 'ready', on: true }));
    r.message(socks[1]!, msg({ t: 'ready', on: true }));
    r.message(socks[2]!, msg({ t: 'ready', on: false }));
    // seat 2 never readied: after the countdown seats 0 and 1 fight
    r.startAt = 1; r.sweep();
    r.message(socks[0]!, msg({ t: 'in', s: 5, f: 2, i: [1, 2], ack: [], fr: 3, adv: [] }));
    const got = socks[1]!.last('in')!;
    expect(got.s).toBe(0);
    expect(got.i).toEqual([1, 2]);
    expect(socks[2]!.last('in')).toBeUndefined();
  });

  it('a newcomer drops in at a step past every control passed on, handed over by a pilot', () => {
    const { r, socks } = room(3);
    r.message(socks[0]!, msg({ t: 'ready', on: true }));
    r.message(socks[1]!, msg({ t: 'ready', on: true }));
    r.startAt = 1; r.sweep();
    r.message(socks[0]!, msg({ t: 'in', f: 2, i: new Array(40).fill(0), ack: [], fr: 0, adv: [] }));
    r.message(socks[1]!, msg({ t: 'in', f: 2, i: new Array(30).fill(0), ack: [], fr: 0, adv: [] }));
    r.message(socks[2]!, msg({ t: 'ship', id: 'stalker' }));
    r.message(socks[2]!, msg({ t: 'ready', on: true }));
    const join = socks[0]!.last('join')!;
    expect(join).toMatchObject({ seat: 2, ship: 'stalker' });
    expect(Number(join.f)).toBeGreaterThan(41);
    expect(socks[1]!.last('join')).toEqual(join);
    const ask = socks[0]!.last('snapreq')!;
    expect(ask.to).toBe(2);
    r.message(socks[0]!, msg({ t: 'snap', to: 2, data: 'STATE' }));
    expect(socks[2]!.last('snap')!.data).toBe('STATE');
    // the newcomer now hears the fight
    r.message(socks[1]!, msg({ t: 'in', f: 32, i: [7], ack: [], fr: 0, adv: [] }));
    expect(socks[2]!.last('in')!.i).toEqual([7]);
  });

  it('quits a silent pilot for them, at the step after their last controls', () => {
    const { r, socks, tick } = room(2);
    r.message(socks[0]!, msg({ t: 'ready', on: true }));
    r.message(socks[1]!, msg({ t: 'ready', on: true }));
    r.message(socks[0]!, msg({ t: 'in', f: 2, i: [1, 1, 1], ack: [], fr: 0, adv: [] }));
    r.closed(socks[0]!);
    for (let k = 0; k < SILENT_MS / 1000 - 1; k++) { tick(1000); r.message(socks[1]!, msg({ t: 'in', f: 2, i: [1], ack: [], fr: 0, adv: [] })); }
    tick(1000);
    const q = socks[1]!.all('in').find((m) => m.room)!;
    expect(q).toMatchObject({ s: 0, f: 5, room: true });
    expect((q.i as number[])[0]! & (1 << 23)).not.toBe(0);
    // and the seat is freed when its player never comes back
    tick(HOLD_MS);
    expect(r.seats[0]).toBeNull();
  });

  it('holds a dropped seat for its token', () => {
    const { r, socks, tick } = room(2);
    const token = socks[0]!.last('seat')!.token as string;
    r.closed(socks[0]!);
    tick(HOLD_MS - 2000);
    const back = new Fake();
    r.message(back, msg({ t: 'join', token }));
    expect(back.last('seat')?.seat).toBe(0);
    tick(HOLD_MS);
    expect(r.seats[0]).not.toBeNull();
  });

  it('quick match pairs the first two and sends the next arrivals to the same room', () => {
    let now = 0;
    const lobby = new LobbyCore(() => 'ABCDE', () => now);
    const [a, b, c, d] = [new Fake(), new Fake(), new Fake(), new Fake()];
    lobby.arrive(a);
    expect(a.last('wait')).toBeDefined();
    lobby.arrive(b);
    expect(a.last('match')?.code).toBe('ABCDE');
    expect(b.last('match')?.code).toBe('ABCDE');
    now += 5000;
    lobby.arrive(c);
    expect(c.last('match')?.code).toBe('ABCDE');
    now += 60_000;
    lobby.arrive(d);
    expect(d.last('wait')).toBeDefined();
  });

  it('makes codes the room accepts', () => {
    for (let k = 0; k < 50; k++) expect(CODE.test(newCode())).toBe(true);
  });
});
