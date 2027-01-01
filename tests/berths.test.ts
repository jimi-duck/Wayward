import { describe, expect, it } from 'vitest';
import { BERTHS, berthFlag, berthLines } from '../src/content/berths';
import { HUBS } from '../src/content/hubs';
import { SCRIPT } from '../src/content/script';
import { FACE_OF } from '../src/content/faces';
import { markId, SYSTEMS } from '../src/content/parts';
import { World } from '../src/sim/world';

// Berths (content/berths.ts): the cast face to face at a hub's port. Each plays at a hub that has a port, goes on from what the radio
// said on the way in (she has heard it a minute ago), and never sends her to do what she has done. Juno has the last word only where she
// is asked a favour: what she says to it is the way out.

const said = new Set<string>(SCRIPT.flatMap((r) => ('radio' in r.do ? [r.do.radio.text] : [])));

/**
 * A berth that opens a hub with lines of its own (owner, 5 December 2026: Halden starts at the fuel dock), its host perhaps not yet drawn;
 * since 1 January 2027 every hub whose host asks a favour opens at its dock (content/favours.ts).
 */
const OPENS = new Set(['halden_dock', 'belt_dov', 'deep_ossie', 'yards_anand']);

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

  it('end on someone else, or on her answer to a favour, and never say again what the radio said', () => {
    for (const b of BERTHS) {
      expect(b.lines[b.lines.length - 1]!.who === 'Juno', b.id).toBe(OPENS.has(b.id));
      expect(b.lines.filter((l) => said.has(l.text)).map((l) => l.text), b.id).toEqual([]);
    }
  });

  // Dov, Ossie and Oduya sent her to wake a Sentinel she had woken, and Anand to a list she had read (33 of 38 visits, 25 December 2026)
  it('know what she has done: nobody sends her to a Sentinel that is awake, to names she has, or to a list she has read', () => {
    const FIRST = /\b(wake|waking|Ma Saffi first|Ask the Sentinel|Old Mirren)\b/i;
    for (const b of BERTHS) {
      if (OPENS.has(b.id)) continue;
      const needs = b.if.has ?? [];
      const before = berthLines(b, new Set(needs));
      const after = berthLines(b, new Set([...needs, 'frag_manifests', 'frag_witnesses', `relay_${b.stop}`]));
      expect(before.some((l) => FIRST.test(l.text)), `${b.id}: says what is left to do`).toBe(true);
      expect(after.filter((l) => l.who !== 'Juno' && /\b(go and|Ask the|Ma Saffi first|Old Mirren’s got|wake him|wake her)\b/i.test(l.text)).map((l) => l.text), b.id).toEqual([]);
      for (const lines of [before, after]) {
        expect(lines.length, b.id).toBeGreaterThanOrEqual(4);
        expect(lines[lines.length - 1]!.who, b.id).not.toBe('Juno');
        // a flag never leaves her talking to herself, nor two buttons in a row
        for (let i = 1; i < lines.length; i++) expect(lines[i]!.who === 'Juno' && lines[i - 1]!.who === 'Juno', b.id).toBe(false);
      }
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
