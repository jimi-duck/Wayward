import { describe, expect, it } from 'vitest';
import { BERTHS, berthFlag } from '../src/content/berths';
import { HUBS } from '../src/content/hubs';
import { SCRIPT } from '../src/content/script';
import { FACE_OF } from '../src/content/faces';
import { markId, SYSTEMS } from '../src/content/parts';
import { World } from '../src/sim/world';

// Berths (content/berths.ts): the cast face to face at a hub's port. Each plays at a hub that has a port, its lines are the
// story's own (said in flight or on a card already, word for word), and Juno never has the last word.

const said = new Set<string>(SCRIPT.flatMap((r) => ('radio' in r.do ? [r.do.radio.text] : [])));

/** A berth that opens a hub with lines of its own (owner, 5 December 2026: Halden starts at the fuel dock), its host not yet drawn. */
const OPENS = new Set(['halden_dock']);

describe('berths', () => {
  it('play at a hub with a port, with a cast the radio knows', () => {
    for (const b of BERTHS) {
      const hub = HUBS[b.stop];
      expect(hub, b.id).toBeTruthy();
      expect(hub!.areas.some((a) => a.at === 'port'), b.id).toBe(true);
      if (!OPENS.has(b.id)) for (const c of b.cast) expect(c in FACE_OF, `${b.id}: ${c}`).toBe(true);
      expect(berthFlag(b.id)).toBe(`berth_${b.id}`);
    }
  });

  it('end on someone else, and use the long lines the radio carried', () => {
    for (const b of BERTHS) {
      expect(b.lines[b.lines.length - 1]!.who, b.id).not.toBe('Juno');
      const fromRadio = b.lines.filter((l) => said.has(l.text)).length;
      if (!OPENS.has(b.id)) expect(fromRadio, b.id).toBeGreaterThanOrEqual(2);
    }
  });

  it('hand over a Mark step as a gift, fitted free, once', () => {
    const gifts = BERTHS.filter((b) => b.gift);
    expect(gifts.length).toBeGreaterThanOrEqual(4);
    const marks = new Set(SYSTEMS.map(markId));
    for (const b of gifts) {
      expect(marks.has(b.gift!), b.id).toBe(true);
      const w = new World(5);
      const before = w.levels[b.gift!] ?? 0;
      w.berthSeen(b.id);
      expect(w.levels[b.gift!], b.id).toBe(before + 1);
      expect(w.events.some((e) => e.type === 'storyNotice' && e.reason?.includes(b.cast[0]!)), b.id).toBe(true);
    }
    // two systems never get the same gift
    expect(new Set(gifts.map((b) => b.gift)).size).toBe(gifts.length);
  });
});
