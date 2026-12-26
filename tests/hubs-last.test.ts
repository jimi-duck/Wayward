import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { HUBS } from '../src/content/hubs';
import { boardAsked } from '../src/content/board';
import { options, sortieDef, type Journey } from '../src/sim/journey';
import { navPlaces } from '../src/sim/nav';
import { guideTarget } from '../src/sim/guide';
import { hubBoard } from '../src/sim/hubboard';
import { journeyAtHub } from '../src/sim/skip';
import { World } from '../src/sim/world';

// The Last Lanes as one hub (content/hubs.ts, `?hubs=last`, owner 19 December 2026: the six-region map): through the Seam straight
// to the Last Toll, with Lastlight and Oren's three lights folded in. Its gate is dark until she has answered Oren at each light, in
// order, and woken the chorus Sentinel; then Wane Rest, and the Threshold.

const NO = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' } as const;

function last(): { j: Journey; w: World } {
  const j = journeyAtHub(7, undefined, 'last');
  j.status = 'sortie';
  const def = sortieDef(j);
  const w = new World(11, { mode: 'breakout', sortie: { ...def, pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, blockade: false, place: null, thren: 0, calloway: Infinity }, carry: j.carry });
  return { j, w };
}

function run(w: World, secs: number, done: () => boolean, at?: () => { x: number; z: number } | null): void {
  for (let i = 0; i < secs / STEP && !done(); i++) {
    const open = w.comms ?? w.call;
    if (open) w.answer(open.def.choices[open.def.choices.length - 1]!.id);
    const p = at ? at() : w.storyPlace;
    if (p) { w.ship.x = p.x + 3; w.ship.z = p.z; w.ship.vx = w.ship.vz = 0; }
    w.ship.invuln = 99;
    w.step(STEP, NO);
  }
}

describe('the Last Lanes as one hub system', () => {
  it('goes from the Seam straight to the Last Toll, then to Wane Rest', () => {
    const j = journeyAtHub(7, undefined, 'last');
    expect(j.chart.systems.find((s) => s.id === j.at)!.name).toBe('The Last Toll');
    expect(options(j).map((o) => o.to.name)).toEqual(['Wane Rest']);
  });

  it('makes the Last Toll wide, with Oren’s three lights and Dusk Mark as places', () => {
    const { w } = last();
    expect(w.bk!.def.hub).toBe(HUBS.l_toll);
    expect(w.storyGoal().main).toBe(HUBS.l_toll!.question);
    const syms = Object.fromEntries(navPlaces(w).filter((p) => p.id.startsWith('poi:')).map((p) => [p.id, p.sym]));
    expect(syms).toEqual({ 'poi:l_gap': 'signal', 'poi:l_dimrim': 'signal', 'poi:l_step': 'signal', 'poi:l_dusk': 'hostile' });
  });

  it('asks Oren’s questions in order, one at each light, before the Sentinel', () => {
    const { w } = last();
    w.step(STEP, NO);
    const seen: string[] = [];
    const at = (id: string) => navPlaces(w).find((p) => p.id === `poi:${id}`)!;
    // the second light first: nothing is asked there yet
    const dim = at('l_dimrim');
    run(w, 30, () => false, () => ({ x: dim.x, z: dim.z }));
    expect(w.flags.has('light_2')).toBe(false);
    for (const [id, flag, card] of [['l_gap', 'light_1', 'story_oren_who'], ['l_dimrim', 'light_2', 'story_oren_cost'], ['l_step', 'light_3', 'story_oren_why']] as const) {
      const p = at(id);
      expect(guideTarget(w)).toMatchObject({ x: p.x, z: p.z });
      expect(hubBoard(w)!.now!.at).toMatchObject({ x: p.x, z: p.z });
      for (let i = 0; i < 90 / STEP && !(w.flags.has(flag) && seen.includes(card)); i++) {
        const open = w.comms ?? w.call;
        if (open) { seen.push(open.def.id); w.answer(open.def.choices[0]!.id); }
        w.ship.x = p.x + 3; w.ship.z = p.z; w.ship.vx = w.ship.vz = 0; w.ship.invuln = 99;
        w.step(STEP, NO);
      }
      expect(w.flags.has(flag)).toBe(true);
      expect(seen).toContain(card);
    }
    run(w, 5, () => false, () => null);
    expect(w.gateWhy).toBe('reactivate the Sentinel');
  });

  it('asks the Sentinel its questions, plays the last crossing back, then closes the chapter', () => {
    const { w } = last();
    for (const f of ['light_1', 'light_2', 'light_3', 'oren_asked']) w.flags.add(f);
    w.step(STEP, NO);
    const rl = w.gateRelay!;
    const seen: string[] = [];
    let echoed = 0, shown = null as ReturnType<World['chapterPending']>;
    for (let i = 0; i < 600 / STEP && !shown; i++) {
      const open = w.comms ?? w.call;
      if (open) { seen.push(open.def.id); w.answer(open.def.id === 'board_last_1' ? 'keys' : open.def.id === 'board_last_2' ? 'people' : open.def.choices[open.def.choices.length - 1]!.id); }
      if (!w.flags.has('relay_l_toll')) { w.ship.x = rl.x + 3; w.ship.z = rl.z; w.ship.vx = w.ship.vz = 0; }
      w.ship.invuln = 99;
      w.step(STEP, NO);
      echoed = Math.max(echoed, w.echoNow()?.length ?? 0);
      // (read between the systems, once the night has been played back)
      if (w.flags.has('echo_l_toll') && !w.echoNow()) shown = w.chapterPending();
    }
    expect(w.flags.has(boardAsked('l_toll'))).toBe(true);
    expect([...new Set(seen.filter((x) => x.startsWith('board_')))]).toEqual(['board_last_1', 'board_last_2']);
    expect(echoed).toBe(3);
    expect(shown!.question).toBe(HUBS.l_toll!.question);
    expect(shown!.told.every((x) => x.right)).toBe(true);
    expect(shown!.stood.map((s) => s.who)).toEqual(['Oren Lisle']);
    expect(shown!.nextQuestion).toBe('Who’s coming with you through the last gate?');
  });
});
