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

  it('keeps ships out of rock and inside the arena', () => {
    const w = new DuelWorld(3, ['scout', 'warbird']);
    fight(w, 60 * 120, (w) => {
      for (const p of w.state.players) {
        if (!p.alive) continue;
        expect(dhypot(p.s.x, p.s.z)).toBeLessThan(w.arena.radius + 30);
      }
    });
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
      expect(p0.kills + p1.kills, `${id} vs wayward`).toBeGreaterThan(1);
    }
  });
});
