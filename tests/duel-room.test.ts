import { describe, expect, it } from 'vitest';
import { ArenaCore, GRACE_MS, LIST_TTL, ListCore, LONE_MS, SEATS, SILENT_MS, type Sock } from '../worker/duel';

class Fake implements Sock {
  got: Array<Record<string, unknown>> = [];
  closed = false;
  send(d: string): void { if (this.closed) throw new Error('closed'); this.got.push(JSON.parse(d) as Record<string, unknown>); }
  close(): void { this.closed = true; }
  last(t: string): Record<string, unknown> | undefined { return [...this.got].reverse().find((m) => m.t === t); }
  all(t: string): Array<Record<string, unknown>> { return this.got.filter((m) => m.t === t); }
}

const msg = (o: object): string => JSON.stringify(o);

function arena() {
  let now = 1000;
  const a = new ArenaCore(() => now);
  const join = (army = 'gutter', token?: string): Fake => { const s = new Fake(); a.message(s, msg({ t: 'join', army, token })); return s; };
  return { a, join, tick: (ms: number) => { now += ms; a.sweep(); } };
}

describe('the duel arena', () => {
  it('starts a fight at once for the first pilot, alone', () => {
    const { a, join } = arena();
    const s = join('office');
    expect(s.last('seat')?.seat).toBe(0);
    const st = s.last('start')!;
    expect((st.ships as unknown[])[0]).toBe('o_ambush');
    expect((st.ships as unknown[]).filter(Boolean)).toHaveLength(1);
    expect(a.playing).toBe(true);
    expect(a.status()).toEqual({ pilots: 1, max: SEATS, armies: ['office', 'thren'], sides: [1, 0], sideMax: 4, fill: 3, goal: 25, mode: 'war' });
  });

  it('drops later pilots into the fight with a hand-over from someone in it', () => {
    const { join } = arena();
    const first = join();
    first.got = [];
    const second = join('office');
    expect(second.last('start')).toBeUndefined();
    const j = first.last('join')!;
    expect(j.seat).toBe(1);
    // the Office isn't in this battle (the Gutter v Custody): the side with fewer pilots, in its first ship
    expect(j.ship).toBe('o_ambush');
    expect(second.all('join')).toHaveLength(1);
    expect(first.last('snapreq')!.to).toBe(1);
  });

  it('takes eight, then says full', () => {
    const { join } = arena();
    const socks = Array.from({ length: SEATS }, () => join());
    socks.forEach((s, i) => expect(s.last('seat')?.seat).toBe(i));
    const late = join();
    expect(late.last('full')?.max).toBe(SEATS);
    expect(late.closed).toBe(true);
  });

  it('relays controls stamped with the sender seat', () => {
    const { a, join } = arena();
    const x = join(), y = join();
    a.message(x, msg({ t: 'snap', to: 1, data: '{}' }));
    expect(y.last('snap')).toBeDefined();
    a.message(x, msg({ t: 'in', s: 5, f: 2, i: [1, 2], ack: [], fr: 3, adv: [] }));
    expect(y.last('in')!.s).toBe(0);
    expect(x.all('in')).toHaveLength(0);
  });

  it('frees the seat on a pilot’s own quit, and ends the fight with the last one', () => {
    const { a, join } = arena();
    const x = join();
    a.message(x, msg({ t: 'in', f: 2, i: [1 << 23], ack: [], fr: 0, adv: [] }));
    expect(a.pilots).toBe(0);
    expect(a.playing).toBe(false);
    // the next one in starts a fresh fight
    const y = join();
    expect(y.last('start')).toBeDefined();
  });

  it('quits a silent pilot for them, so the others fly on', () => {
    const { a, join, tick } = arena();
    const x = join(), y = join();
    a.message(x, msg({ t: 'snap', to: 1, data: '{}' }));
    a.message(x, msg({ t: 'in', f: 2, i: [5, 5, 5], ack: [], fr: 0, adv: [] }));
    tick(SILENT_MS / 2);
    a.message(y, msg({ t: 'in', f: 20, i: [5], ack: [], fr: 0, adv: [] }));
    tick(SILENT_MS / 2 + 10);
    const q = y.last('in')!;
    expect(q.s).toBe(0);
    expect(q.f).toBe(5);
    expect(x.last('dropped')).toBeDefined();
    expect(a.pilots).toBe(1);
  });

  it('starts afresh for a newcomer when the only pilot in goes quiet before handing over', () => {
    const { a, join, tick } = arena();
    const x = join();
    a.closed(x);
    const y = join();
    expect(y.last('start')).toBeUndefined();
    tick(GRACE_MS + SILENT_MS + 10);
    expect(y.last('start')).toBeDefined();
    expect(a.pilots).toBe(1);
  });

  it('gives a device time to build its fight view, and lets a lone pilot be quiet a while', () => {
    const { a, join, tick } = arena();
    const x = join();
    // no controls yet: the phone is still compiling shaders
    tick(GRACE_MS - 100);
    expect(x.last('dropped')).toBeUndefined();
    a.message(x, msg({ t: 'in', f: 2, i: [5], ack: [], fr: 0, adv: [] }));
    // alone, nobody waits on it: quiet past the usual limit keeps the seat
    tick(SILENT_MS + 1000);
    expect(x.last('dropped')).toBeUndefined();
    tick(LONE_MS);
    expect(x.last('dropped')).toBeDefined();
    expect(a.pilots).toBe(0);
  });

  it('gives a pilot whose connection blipped the same seat back', () => {
    const { a, join } = arena();
    const x = join();
    const tok = String(x.last('seat')!.token);
    a.closed(x);
    const again = join('gutter', tok);
    expect(again.last('seat')!.seat).toBe(0);
    expect(again.last('seat')!.state).toBe('in');
  });

  it('survives a socket that throws on send', () => {
    const { a, join } = arena();
    const x = join(), y = join();
    y.closed = true;
    expect(() => a.message(x, msg({ t: 'in', f: 2, i: [1], ack: [], fr: 0, adv: [] }))).not.toThrow();
  });

  it('keeps the sides fair: four a side at most, the rest go to the other side', () => {
    const { a, join } = arena();
    for (let k = 0; k < 6; k++) join('gutter');
    expect(a.status().armies).toEqual(['gutter', 'office']);
    expect(a.status().sides).toEqual([4, 2]);
  });

  it('takes its creator’s settings, sends them with the start, and keeps them while it lives', () => {
    const { a } = arena();
    const x = new Fake();
    a.message(x, msg({ t: 'join', army: 'gutter', settings: { fill: 4, goal: 15 } }));
    expect(x.last('start')).toMatchObject({ fill: 4, goal: 15 });
    // a later pilot can't change them
    const y = new Fake();
    a.message(y, msg({ t: 'join', army: 'office', settings: { fill: 0, goal: 40 } }));
    expect(a.status()).toMatchObject({ fill: 4, goal: 15 });
    // nonsense is held to the choices on offer
    const b = arena(), z = new Fake();
    b.a.message(z, msg({ t: 'join', army: 'gutter', settings: { fill: 99, goal: -1 } }));
    expect(b.a.status()).toMatchObject({ fill: 3, goal: 25 });
  });
});

describe('the list of open battles', () => {
  it('lists battles with pilots in, fullest first, and forgets the empty and the silent', () => {
    let now = 0;
    const l = new ListCore(() => now);
    const st = (pilots: number) => ({ pilots, max: 8, armies: null, sides: [pilots, 0] as [number, number], sideMax: 4, fill: 3, goal: 25, mode: 'war' as const });
    l.report('aaaa', st(1));
    l.report('bbbb', st(3));
    l.report('NOPE!', st(2));
    expect(l.list().map((r) => r.id)).toEqual(['bbbb', 'aaaa']);
    l.report('bbbb', st(0));
    expect(l.list().map((r) => r.id)).toEqual(['aaaa']);
    now += LIST_TTL + 1;
    expect(l.list()).toEqual([]);
  });
});
