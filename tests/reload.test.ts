import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { migrate } from '../src/meta/save';
import { bankAnswer, checkpoint, endSortie, options, sortieDef, type Journey } from '../src/sim/journey';
import { HUB_PICKS, journeyAtHub, type HubPick } from '../src/sim/skip';
import { World } from '../src/sim/world';

// The game closed in the middle of a system, and opened again (a phone does it often): the system starts from the top with what the save
// carries. Nothing she did there may be asked of her twice and refused, or be gone for good (25 December 2026: the Aster's recorder was,
// and the gate waited for it for ever). `npm run pilot:pacing` flies the whole road like this with PACING_BREAK.

const NO = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' } as const;

function at(pick: HubPick, ...flags: string[]): Journey {
  const j = journeyAtHub(7, undefined, pick);
  j.status = 'sortie';
  j.carry.flags.push(...flags);
  return j;
}
/** The system from its start, with nobody after her. */
const open = (j: Journey): World => new World(11, { mode: 'breakout', sortie: { ...sortieDef(j), pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, blockade: false, place: null, thren: 0, calloway: Infinity }, carry: j.carry });
/** She answers, and the game is closed there and opened again. */
function closeAfter(j: Journey, w: World, choice: string): { j: Journey; w: World } {
  expect(w.answer(choice)).toBe(true);
  bankAnswer(j, w.carry(), w.takePaid());
  const back = migrate(JSON.parse(JSON.stringify(j)))!;
  return { j: back, w: open(back) };
}
/** Hold her at a spot until `until`, saying the first thing to every card but the one waited for. */
const hold = (w: World, secs: number, to: () => { x: number; z: number }, until: () => boolean): void => {
  for (let i = 0; i < secs / STEP && !until(); i++) {
    const p = to(), open = w.comms ?? w.call;
    if (open) { w.answer(open.def.choices[0]!.id); continue; }
    w.ship.x = p.x; w.ship.z = p.z; w.ship.vx = w.ship.vz = 0; w.ship.invuln = 99;
    w.step(STEP, NO);
  }
};

describe('closing the game in the middle of a system', () => {
  it('keeps the Aster’s recorder: the gate does not wait for it again', () => {
    let j = at('belt');
    let w = open(j);
    // she says yes to Dov at the dock and closes it there (the app keeps everything after a berth, main.ts keepAll)...
    const port = w.bk!.port!;
    hold(w, 5, () => port, () => w.phase === 'dock');
    expect(w.berthDue()?.id).toBe('belt_dov');
    w.berthSeen('belt_dov', true);
    checkpoint(j, w.carry());
    j = migrate(JSON.parse(JSON.stringify(j)))!;
    w = open(j);
    expect(w.berthDue()).toBeNull();
    // ...and again after every card there is: Ada's voice on the recorder
    const met: string[] = [];
    for (let n = 0; n < 12 && !met.includes('story_ada'); n++) {
      hold(w, 60, () => { const sp = w.storyPlace; return sp ? { x: sp.x + 2, z: sp.z } : { x: w.ship.x, z: w.ship.z }; }, () => !!(w.comms ?? w.call));
      const card = w.comms ?? w.call;
      if (!card) continue;
      met.push(card.def.id);
      ({ j, w } = closeAfter(j, w, card.def.choices[0]!.id));
    }
    expect(met).toContain('story_ada');
    expect(met.filter((x, i) => met.indexOf(x) !== i)).toEqual([]);
    expect(w.flags.has('frag_blackbox')).toBe(true);
    expect(w.bk!.def.hub!.needs[0]!.flags.some((f) => w.flags.has(f))).toBe(true);
  });

  it('mends a save already stuck like that: a place whose beat was heard is done', () => {
    const j = at('belt', 'aster_cutting');
    j.carry.seen.push('bk_kessler', 'story_salvor', 'bk_cut_done', 'bk_box', 'story_ada');
    expect(j.carry.flags).not.toContain('frag_blackbox');
    expect(open(j).flags.has('frag_blackbox')).toBe(true);
  });

  it('brings Brook’s card back, and his chase with it, if she closed it before the chase was over', () => {
    const j = at('halden', 'ilse_lead', 'brook_met', 'restocked_halden', 'ilse_met', 'frag_order', 'order_aboard', 'clue_order_sig', 'copy_warden', 'ada_named', 'berth_halden_dock', 'relay_halden');
    const mid = { x: 200, z: -300 };
    let w = open(j);
    hold(w, 60, () => mid, () => w.comms?.def.id === 'story_brook_road');
    const back = closeAfter(j, w, 'rescue');
    w = back.w;
    expect(back.j.carry.seen).not.toContain('story_brook_road');
    hold(w, 60, () => mid, () => w.comms?.def.id === 'story_brook_road');
    w.answer('rescue');
    w.step(STEP, NO);
    expect(w.stage?.def.id).toBe('brook_transport');
    // the chase over, his card is behind her
    const tg = w.stage!.run!.target!;
    w.aliens.splice(w.aliens.indexOf(tg), 1);
    hold(w, 3, () => mid, () => w.flags.has('brook_taken'));
    expect(w.flags.has('brook_taken')).toBe(true);
    expect(w.carry().seen).toContain('story_brook_road');
  });

  it('does not offer a job she has done again, and still counts it as she leaves', () => {
    for (const pick of HUB_PICKS) {
      const j = at(pick), def = sortieDef(j);
      const jobs = [def.situation, def.arrivalJob?.sit, ...(def.laterJobs ?? []).map((x) => x.sit), ...Object.values(def.areaJobs ?? {}).map((x) => x.sit)].filter((x): x is string => !!x);
      j.carry.flags.push(...jobs.map((id) => `job_${id}_won`));
      const again = sortieDef(j);
      expect([again.situation, again.arrivalJob, ...(again.laterJobs ?? []), ...Object.values(again.areaJobs ?? {})].filter(Boolean), pick).toEqual([]);
      const w = open(j);
      w.run.escaped = true;
      j.dest ??= options(j)[0]?.to.id ?? null;
      endSortie(j, w.result());
      const left = Object.values(j.chart.situations ?? {}).filter((q) => jobs.includes(q.id) && !q.done);
      expect(left.map((q) => q.id), pick).toEqual([]);
    }
  });
});
