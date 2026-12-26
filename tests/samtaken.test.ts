import { describe, expect, it } from 'vitest';
import { CARD_BY_ID } from '../src/sim/comms';
import { SCRIPT } from '../src/content/script';
import { Script, type Ctx } from '../src/sim/script';
import type { Busy } from '../src/sim/desk';
import { THRESHOLD_COVER } from '../src/content/waves';

// The low point (owner, 19 December 2026): the truth reaches Cerro at the Seam, and Custody takes Sam for the code he gave her.
// One scene at the mast since 25 December 2026: it was four radio lines in a system she crosses in under a minute, and most of it was
// heard a system later.
describe('Sam is taken', () => {
  const row = (id: string) => SCRIPT.find((r) => r.id === id)!;

  /** The Seam as the script tells it: every card answered as it opens, the mast woken at 12 s. Seconds each card opened, in order. */
  const seam = (): Array<[string, number]> => {
    const flags = new Set<string>(['hubs']), done = new Set<string>(), s = new Script(SCRIPT, 'seam', new Set()), out: Array<[string, number]> = [];
    for (let t = 0; t < 90; t += 0.1) {
      const c = { t, arrived: 0, busy: 'free' as Busy, free: true, slow: true, tank: 0, pursuit: Infinity, flags, cardDone: (id: string) => done.has(id), dist: (site: string) => (site === 'mast' ? Math.max(0, 600 - t * 39) : site === 'relay' ? (t > 20 ? 0 : 1e9) : 1e9) } as Ctx;
      for (const o of s.step(c)) if ('card' in o) { out.push([o.card, t]); done.add(o.card); const f = CARD_BY_ID[o.card]?.choices[0]?.win?.flag; if (typeof f === 'string') flags.add(f); flags.add(o.card); } else if ('wall' in o) flags.add(o.wall);
    }
    return out;
  };

  it('is cut off at the Seam, in the scene that began it: the Voice, Ada’s seventh memory, then Sam', () => {
    const cards = seam();
    expect(cards.map(([id]) => id)).toEqual(['seam_voice', 'warden_note_7', 'seam_sam']);
    // Sam answers the memory: his card follows it at once, wherever she is
    expect(cards[2]![1] - cards[1]![1]).toBeLessThan(3);
    for (const id of ['se_voice', 'se_note', 'se_sam']) expect(row(id)).toMatchObject({ stop: 'seam', main: true });
    const sam = CARD_BY_ID.seam_sam!;
    expect(sam.choices).toHaveLength(1);
    expect(sam.choices[0]!.win!.flag).toBe('sam_taken');
  });

  it('has Calloway say she has him as the last hub begins, and ADA-1 asks her question after Oren’s first', () => {
    expect(row('se_held')).toMatchObject({ stop: 'l_toll', main: true, if: { has: ['sam_taken'], not: ['sam_freed'] } });
    // (a card of its own, 20 seconds after Oren’s, and once only)
    expect(row('se_implant')).toMatchObject({ stop: 'l_toll', main: true, on: { on: 'after', row: 'lg_oren', delay: 20 }, if: { not: ['implant_kept', 'implant_rewritten', 'implant_burned'] } });
  });

  it('keeps him off the radio until he is freed at the Threshold', () => {
    // nobody is Sam past the Seam, unless he has been let go
    // (Lastlight and Dusk Mark are folded into the Last Toll and have no place of their own: their rows are never read)
    const last = ['l_toll', 'l_gap', 'l_dimrim', 'l_step', 'l_wane'];
    for (const r of SCRIPT) if (last.includes(r.stop) && 'radio' in r.do && r.do.radio.from === 'Sam Okoro') expect(r.on, r.id).toEqual({ on: 'flag', flag: 'sam_freed' });
    expect(row('th_sam_free').on).toEqual({ on: 'flag', flag: 'sam_freed' });
    // ...nor does he cover her at the last relay from Calloway's own hold
    for (const c of THRESHOLD_COVER) if (c.from === 'Sam Okoro') expect(c.flag).toBe('sam_freed');
  });
});
