import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { CARD_BY_ID } from '../src/sim/comms';
import { SCRIPT } from '../src/content/script';
import { SAM_RINGS } from '../src/content/script/arrivals';
import { relayOf } from '../src/sim/breakout';
import { sortieDef } from '../src/sim/journey';
import { scriptKey } from '../src/sim/road';
import { Script, type Ctx } from '../src/sim/script';
import { journeyAtHub } from '../src/sim/skip';
import { World } from '../src/sim/world';
import type { Busy } from '../src/sim/desk';
import { THRESHOLD_COVER } from '../src/content/waves';
import { PATIENCE_STOPS } from '../src/sim/patience';

// The low point (owner, 19 December 2026): the truth reaches Cerro at the Seam, and Custody takes Sam for the code he gave her.
// One scene at the mast since 25 December 2026: it was four radio lines in a system she crosses in under a minute, and most of it was
// heard a system later. Since 1 January 2027 Ada's plan has the quiet before the gate opens, and he rings as she leaves.
describe('Sam is taken', () => {
  const row = (id: string) => SCRIPT.find((r) => r.id === id)!;

  /** The Seam as the script tells it: every card answered as it opens, its Sentinel's yes at 15 s (unless she forces it) and the mast awake at 20.
   * Seconds each card opened, in order. */
  const seam = (forced = false): Array<[string, number]> => {
    const flags = new Set<string>(['hubs']), done = new Set<string>(), s = new Script(SCRIPT, 'seam', new Set()), out: Array<[string, number]> = [];
    for (let t = 0; t < 90; t += 0.1) {
      if (t > 15 && !forced) flags.add('relay_seam_trusted');
      const c = { t, arrived: 0, busy: 'free' as Busy, free: true, slow: true, tank: 0, pursuit: Infinity, flags, cardDone: (id: string) => done.has(id), dist: (site: string) => (site === 'mast' ? Math.max(0, 600 - t * 39) : site === 'relay' ? (t > 20 ? 0 : 1e9) : 1e9) } as Ctx;
      for (const o of s.step(c)) if ('card' in o) { out.push([o.card, t]); done.add(o.card); const f = CARD_BY_ID[o.card]?.choices[0]?.win?.flag; if (typeof f === 'string') flags.add(f); flags.add(o.card); } else if ('wall' in o) flags.add(o.wall);
    }
    return out;
  };

  // (the Voice asked for Ada's key here first, until 1 January 2027: it is met at Hollowforge)
  it('is cut off at the Seam, in the scene that began it: Ada’s seventh memory, then Sam', () => {
    const cards = seam();
    expect(cards.map(([id]) => id)).toEqual(['warden_note_7', 'seam_sam']);
    // the plan as its Sentinel says yes, before the gate opens and Custody come
    expect(cards[0]![1]).toBeLessThan(20);
    // it sinks in, and then he rings
    expect(cards[1]![1] - cards[0]![1]).toBeGreaterThanOrEqual(SAM_RINGS - 0.2);
    expect(cards[1]![1] - cards[0]![1]).toBeLessThan(SAM_RINGS + 3);
    for (const id of ['se_note', 'se_sam']) expect(row(id)).toMatchObject({ stop: 'seam', main: true });
    const sam = CARD_BY_ID.seam_sam!;
    expect(sam.choices).toHaveLength(1);
    expect(sam.choices[0]!.win!.flag).toBe('sam_taken');
  });

  it('tells it all the same if she forces the gate: the plan is there once it is open', () => {
    const cards = seam(true);
    expect(cards.map(([id]) => id)).toEqual(['warden_note_7', 'seam_sam']);
    expect(cards[0]![1]).toBeGreaterThanOrEqual(20);
  });

  // flown, 1 January 2027: the plan sat out the fight the open gate brings, and opened in the ring with his call a third of a second behind it
  it('is flown that way round: the plan while it is quiet, and Sam as she leaves, before she jumps', () => {
    const j = journeyAtHub(7, undefined, 'hollows');
    j.status = 'sortie';
    j.at = j.chart.systems.find((s) => scriptKey(j.chart, s) === 'seam')!.id;
    j.carry.flags.push('sentinels_hub_trusted');
    const w = new World(11, { mode: 'breakout', sortie: { ...sortieDef(j), pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, blockade: false, place: null, thren: 0, calloway: Infinity }, carry: j.carry });
    const b = w.bk!, mast = relayOf(b)!, seen: Array<{ id: string; at: number; awake: boolean; jumping: boolean }> = [];
    for (let i = 0; i < 90 / STEP && w.phase !== 'over'; i++) {
      if (w.comms) { seen.push({ id: w.comms.def.id, at: w.runTime, awake: w.flags.has('relay_seam'), jumping: b.jumpT >= 0 }); w.answer(w.comms.def.choices[0]!.id); continue; }
      // in to the mast as fast as she flies (sixteen seconds), and straight to the ring the moment it is awake
      const to = w.flags.has('relay_seam') ? b.lane : mast, off = to === mast ? (w.runTime > 16 ? 3 : 300) : 0;
      if (b.jumpT < 0) { w.ship.x = to.x + off; w.ship.z = to.z; w.ship.vx = w.ship.vz = 0; }
      w.ship.invuln = 99;
      w.step(STEP, { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' });
      w.events.length = 0;
    }
    expect(seen.map((x) => x.id)).toEqual(['warden_note_7', 'seam_sam']);
    expect(seen[0]!.awake).toBe(false);
    expect(seen[1]!.at - seen[0]!.at).toBeGreaterThan(3);
    expect(seen.some((x) => x.jumping)).toBe(false);
    expect(w.flags.has('sam_taken')).toBe(true);
    expect(w.run.escaped).toBe(true);
  }, 30000);

  it('has ADA-1 ask her question by Oren’s second light, and Calloway bring him with her as the gate opens', () => {
    expect(row('se_implant')).toMatchObject({ stop: 'l_toll', main: true, on: { on: 'place', place: 'lt_way2' }, if: { not: ['implant_kept', 'implant_rewritten', 'implant_burned'] } });
    // (a voice on the radio as she came in, and another at Dusk Mark, until 1 January 2027: now her ship is there, and so is he)
    for (const [id, card, turned] of [['lt_calloway', 'story_calloway_toll', false], ['lt_calloway_turned', 'story_calloway_toll_turned', true]] as const) {
      expect(row(id), id).toMatchObject({ stop: 'l_toll', main: true, do: { card }, on: { on: 'after', row: 'lt_relay' } });
      const c = row(id).if!;
      expect([c.has?.includes('sam_taken'), c.not?.includes('sam_freed'), c.has?.includes('calloway_turned'), c.not?.includes('calloway_turned')], id).toEqual([true, true, turned, !turned]);
      // whatever she says, they have met and the Patience goes
      for (const a of CARD_BY_ID[card]!.choices) expect([a.win.flag].flat(), `${card} ${a.id}`).toContain(PATIENCE_STOPS.l_toll!.gone);
    }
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
