import { describe, expect, it } from 'vitest';
import { DUEL_SHIPS, type DuelShipId } from '../src/content/duel';
import { dhypot } from '../src/core/dmath';
import { botControls } from '../src/sim/duel/bot';
import { DuelWorld } from '../src/sim/duel/world';

const fight = (w: DuelWorld, steps: number, each?: (w: DuelWorld) => void) => {
  for (let n = 0; n < steps; n++) {
    w.step([botControls(w.state, w.arena, 0), botControls(w.state, w.arena, 1)]);
    w.events.length = 0;
    each?.(w);
  }
};

describe('the duel', () => {
  it('plays out the same from the same seed and controls', () => {
    const a = new DuelWorld(7, ['wayward', 'raptor']), b = new DuelWorld(7, ['wayward', 'raptor']);
    fight(a, 3600); fight(b, 3600);
    expect(a.checksum()).toBe(b.checksum());
  });

  it('rewinds to a snapshot and replays to the same bits', () => {
    const w = new DuelWorld(11, ['lancer', 'stalker']);
    fight(w, 900);
    const snap = w.snapshot();
    fight(w, 600);
    const end = w.checksum();
    w.restore(snap);
    fight(w, 600);
    expect(w.checksum()).toBe(end);
  });

  it('keeps ships out of rock and inside the fence', () => {
    const w = new DuelWorld(3, ['scout', 'warbird']);
    fight(w, 60 * 120, (w) => {
      for (const p of w.state.players) {
        if (!p?.alive) continue;
        expect(dhypot(p.s.x, p.s.z)).toBeLessThanOrEqual(w.arena.radius);
      }
    });
  });

  it('the fence holds a ship flying straight at it, and stings', () => {
    const w = new DuelWorld(3, ['scout', null]);
    const p = w.state.players[0]!;
    p.s.x = 0; p.s.z = -200; p.s.heading = Math.PI / 2; // nose toward -z... whichever way, full ahead into the edge
    let stung = 0;
    for (let n = 0; n < 600; n++) {
      w.step([{ turn: 0, thrust: 1, roll: false, brk: false, rollDir: 0, fire: false, torpedo: false }, null]);
      stung += w.events.filter((e) => e.type === 'fenceHit').length;
      w.events.length = 0;
      const q = w.state.players[0]!;
      if (q.alive) expect(dhypot(q.s.x, q.s.z)).toBeLessThanOrEqual(w.arena.radius);
    }
    expect(stung).toBeGreaterThan(0);
  });

  it('six pilots: everyone fights everyone, and the kills add up to the deaths that were credited', () => {
    const ids = DUEL_SHIPS.map((s) => s.id) as DuelShipId[];
    const w = new DuelWorld(8, ids);
    let credited = 0;
    for (let n = 0; n < 60 * 180; n++) {
      w.step(w.state.players.map((_, i) => botControls(w.state, w.arena, i)));
      for (const e of w.events) if (e.type === 'kill' && e.by !== null) credited++;
      w.events.length = 0;
    }
    const kills = w.state.players.reduce((k, p) => k + (p?.kills ?? 0), 0);
    expect(kills).toBe(credited);
    expect(w.state.players.filter((p) => (p?.kills ?? 0) > 0).length).toBeGreaterThan(2);
  });

  it('lays out an arena with clear spawns', () => {
    const w = new DuelWorld(5, ['wayward', 'wayward']);
    expect(w.arena.rocks.length).toBeGreaterThan(30);
    for (const s of w.arena.spawns) for (const r of w.arena.rocks) expect(dhypot(s.x - r.x, s.z - r.z)).toBeGreaterThan(r.r + 10);
  });

  it('every ship can fight: bots trade kills within five minutes', () => {
    const ids = DUEL_SHIPS.map((s) => s.id) as DuelShipId[];
    for (const id of ids) {
      const w = new DuelWorld(21, [id, 'wayward']);
      fight(w, 60 * 300);
      const [p0, p1] = w.state.players;
      expect(p0!.kills + p1!.kills, `${id} vs wayward`).toBeGreaterThan(1);
    }
  });

  it('keeps the arena at its fill with bots, who make way for pilots', () => {
    const w = new DuelWorld(31, ['wayward'], undefined, 3);
    w.step([null]);
    expect(w.seats).toEqual([0, 8, 9]);
    w.join(1, 'lancer');
    w.step([null, null]);
    expect(w.seats).toEqual([0, 1, 8]);
    w.join(2, 'scout');
    w.step([null, null, null]);
    expect(w.seats).toEqual([0, 1, 2]);
    w.leave(1); w.leave(2);
    w.step([null]);
    expect(w.seats).toEqual([0, 8, 9]);
    // the bots fight: in a minute and a half someone scores
    for (let k = 0; k < 90 * 60; k++) w.step([null]);
    expect(w.state.players.reduce((n, p) => n + (p?.kills ?? 0), 0)).toBeGreaterThan(0);
  });
});
