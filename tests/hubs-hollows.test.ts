import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { HUBS } from '../src/content/hubs';
import { boardAsked } from '../src/content/board';
import { gateOf } from '../src/sim/chart';
import { sortieDef, type Journey } from '../src/sim/journey';
import { navPlaces } from '../src/sim/nav';
import { guideTarget } from '../src/sim/guide';
import { hubBoard } from '../src/sim/hubboard';
import { journeyAtHub } from '../src/sim/skip';
import { World } from '../src/sim/world';

// The Hollows as one hub (content/hubs.ts, `?hubs=hollows`, owner 19 December 2026: the six-region map): through the Tollgate
// straight to Hollowforge, a Voice foundry, with the rest of the Hollows folded in. No dock: nothing human lives here. Its gate is
// dark until she has flown by the pattern, heard the two voices at Palecairn and woken the loud Sentinel; then the Seam.

const NO = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' } as const;

function hollows(): { j: Journey; w: World } {
  const j = journeyAtHub(7, undefined, 'hollows');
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

describe('the Hollows as one hub system', () => {
  it('goes from the Tollgate straight to Hollowforge, then to the Seam', () => {
    const j = journeyAtHub(7, undefined, 'hollows');
    expect(j.chart.systems.find((s) => s.id === j.at)!.name).toBe('Hollowforge');
    expect(j.dest).toBe(gateOf(j.chart, 6).id);
  });

  it('makes Hollowforge wide, with the foundry berth and four places', () => {
    const { w } = hollows();
    expect(w.bk!.def.hub).toBe(HUBS.h_forge);
    expect(w.storyGoal().main).toBe(HUBS.h_forge!.question);
    const syms = Object.fromEntries(navPlaces(w).filter((p) => p.id.startsWith('poi:')).map((p) => [p.id, p.sym]));
    expect(syms).toEqual({ 'poi:h_cairn': 'signal', 'poi:h_vault': 'hostile', 'poi:h_cinder': 'hostile', 'poi:h_gaunt': 'signal' });
    // the foundry's berth: the work bay between Yard Nine and the Last Toll (upgrades rework, 24 December 2026)
    expect(navPlaces(w).find((p) => p.id === 'port')).toBeDefined();
    expect(w.bk!.port?.name).toBe('The Factory Dock');
  });

  it('keeps the Jump Gate dark until the pattern is seen, the voices are heard, the Kestrel’s people are out and the Sentinel is awake', () => {
    const { w } = hollows();
    w.step(STEP, NO);
    expect(w.gateWhy).toBe('check the strange signal first');
    run(w, 400, () => w.flags.has('pattern_seen'));
    expect(w.flags.has('pattern_seen')).toBe(true);
    run(w, 5, () => false, () => null);
    expect(w.gateWhy).toBe('hear the two voices at Palecairn first');
    const cairn = navPlaces(w).find((p) => p.id === 'poi:h_cairn')!;
    expect(hubBoard(w)!.now!.at).toMatchObject({ x: cairn.x, z: cairn.z });
    expect(guideTarget(w)).toMatchObject({ x: cairn.x, z: cairn.z });
    // into Palecairn, and wait there for the two voices ("trust neither" still counts: she heard them)
    run(w, 400, () => w.flags.has('voices_heard'), () => w.storyPlace ?? { x: cairn.x, z: cairn.z });
    expect(w.flags.has('voices_heard')).toBe(true);
    run(w, 5, () => false, () => null);
    expect(w.gateWhy).toBe('help the Kestrel’s crew first');
    // on to the wreck: the race for the lifepods is on as she comes in sight of it, and the Sentinel waits however it goes
    const wreck = w.favourAt!;
    expect(hubBoard(w)!.now!.at).toMatchObject({ x: wreck.x, z: wreck.z });
    expect(guideTarget(w)).toMatchObject({ x: wreck.x, z: wreck.z });
    run(w, 200, () => w.flags.has('kestrel_over'), () => { const e = w.stage?.def.id === 'kestrel' ? w.encounter : null; return e ? { x: e.x - 3, z: e.z } : wreck; });
    expect(w.flags.has('kestrel_over')).toBe(true);
    expect(w.flags.has('friend_kestrel')).toBe(true);
    run(w, 1, () => false, () => null);
    expect(w.gateWhy).toBe('reactivate the Sentinel');
  });

  it('asks the Sentinel its questions, plays the convoy back, then closes the chapter', () => {
    const { w } = hollows();
    for (const f of ['pattern_seen', 'voices_heard', 'kestrel_over', 'echo_trust']) w.flags.add(f);
    w.step(STEP, NO);
    const rl = w.gateRelay!;
    const seen: string[] = [];
    let echoed = 0, shown = null as ReturnType<World['chapterPending']>;
    for (let i = 0; i < 600 / STEP && !shown; i++) {
      const open = w.comms ?? w.call;
      if (open) { seen.push(open.def.id); w.answer(open.def.id === 'board_hollows_1' ? 'cyrite' : open.def.id === 'board_hollows_2' ? 'echo' : open.def.choices[open.def.choices.length - 1]!.id); }
      if (!w.flags.has('relay_h_forge')) { w.ship.x = rl.x + 3; w.ship.z = rl.z; w.ship.vx = w.ship.vz = 0; }
      w.ship.invuln = 99;
      w.step(STEP, NO);
      echoed = Math.max(echoed, w.echoNow()?.length ?? 0);
      // (read between the systems, once the night has been played back)
      if (w.flags.has('echo_h_forge') && !w.echoNow()) shown = w.chapterPending();
    }
    expect(w.flags.has(boardAsked('h_forge'))).toBe(true);
    expect(seen.filter((x) => x.startsWith('board_'))).toEqual(['board_hollows_1', 'board_hollows_2']);
    expect(echoed).toBe(4);
    expect(shown!.question).toBe(HUBS.h_forge!.question);
    expect(shown!.told.every((x) => x.right)).toBe(true);
    expect(shown!.stood.map((s) => s.who)).toEqual(['Echo']);
    expect(shown!.nextQuestion).toBe(HUBS.l_toll!.question);
  });
});
