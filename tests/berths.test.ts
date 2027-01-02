import { describe, expect, it } from 'vitest';
import { BERTHS, berthFlag, berthLines, boatPlace, hostName } from '../src/content/berths';
import { HUBS } from '../src/content/hubs';
import { LEGS } from '../src/content/road';
import { SCRIPT } from '../src/content/script';
import { FACE_OF } from '../src/content/faces';
import { markId, SYSTEMS } from '../src/content/parts';
import { World } from '../src/sim/world';
import { meets } from '../src/sim/places';

// Berths (content/berths.ts): the cast face to face at a hub's port. Each plays at a hub that has a port, goes on from what the radio
// said on the way in (she has heard it a minute ago), and never sends her to do what she has done. Juno has the last word only where she
// is asked a favour: what she says to it is the way out. Whoever opens a system has a boat to come out to her in (tests/boats.test.ts).

const said = new Set<string>(SCRIPT.flatMap((r) => ('radio' in r.do ? [r.do.radio.text] : [])));

/**
 * A berth that opens a hub with lines of its own (owner, 5 December 2026: Halden starts at the fuel dock), its host perhaps not yet drawn;
 * since 1 January 2027 every hub opens at its dock: the five whose host asks a favour (content/favours.ts), the Voice at its factory, and
 * Oren Lisle with his three questions.
 */
const OPENS = new Set(['halden_dock', 'kessel_oduya', 'belt_dov', 'deep_ossie', 'yards_anand', 'forge_voice', 'last_oren']);

describe('berths', () => {
  it('play at a hub with a port, with a cast the radio knows', () => {
    for (const b of BERTHS) {
      const hub = HUBS[b.stop];
      expect(hub, b.id).toBeTruthy();
      expect(hub!.areas.some((a) => a.at === 'port') || !!LEGS.flat().find((s) => s.script === b.stop)?.port, b.id).toBe(true);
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

  it('whoever opens a system can come out to her: a boat of their own, pulling alongside, for the same talk', () => {
    expect(new Set(BERTHS.filter((b) => b.boat).map((b) => b.id))).toEqual(OPENS);
    for (const b of BERTHS) {
      if (!b.boat) continue;
      const p = boatPlace(b);
      expect(meets(p), b.id).toBe(true);
      expect([p.host, p.stop, p.done], b.id).toEqual([b.id, b.stop, berthFlag(b.id)]);
      // (the Voice has no name yet when its drone comes out to her: the line says what she sees)
      if (b.boat.verb) expect(p.verb, b.id).toBe(b.boat.verb); else expect(p.verb, b.id).toContain(b.cast[0]!);
      // (the same words at the dock and alongside: none of them says where she is)
      expect(b.lines.filter((l) => /\b(this dock|the dock here|at my dock|come in and sit|welcome to)\b/i.test(l.text)).map((l) => l.text), b.id).toEqual([]);
    }
  });

  // Dov, Ossie and Oduya sent her to wake a Sentinel she had woken, and Anand to a list she had read (33 of 38 visits, 25 December 2026).
  // A system's opening scene is played before any of that is done; Ilse's at Halden comes after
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

  // (she can fly out to the pier first: he sent her there for a tin she had aboard, 2 January 2027)
  it('has Ben Anand know whether she has been to Mirren’s yet', () => {
    const b = BERTHS.find((x) => x.id === 'yards_anand')!, said = (...flags: string[]) => berthLines(b, new Set(flags)).map((l) => l.text).join(' ');
    expect(said()).toContain('out at her pier');
    expect(said('frag_witnesses')).not.toContain('out at her pier');
    expect(said('frag_witnesses')).toContain('She gave it to you?');
    expect(berthLines(b, new Set(['frag_witnesses'])).length).toBe(berthLines(b, new Set()).length);
  });

  it('are the way out: the last word casts her off, and what she earned by it is counted', () => {
    const w = new World(5);
    (w as unknown as { phase: string }).phase = 'dock';
    const miners = w.standing.miners ?? 0, frontier = w.standing.frontier ?? 0;
    w.berthSeen('kessel_oduya');
    expect(w.phase).toBe('play');
    expect([w.standing.miners! - miners, w.standing.frontier! - frontier]).toEqual([1, 1]);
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
      expect(w.events.some((e) => e.type === 'storyNotice' && e.reason?.includes(hostName(b))), b.id).toBe(true);
    }
    // two systems never get the same gift
    expect(new Set(gifts.map((b) => b.gift)).size).toBe(gifts.length);
  });
});
