import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { HUBS } from '../src/content/hubs';
import { boardAsked } from '../src/content/board';
import { gateOf } from '../src/sim/chart';
import { options, sortieDef, type Journey } from '../src/sim/journey';
import { navPlaces } from '../src/sim/nav';
import { guideTarget } from '../src/sim/guide';
import { hubBoard } from '../src/sim/hubboard';
import { journeyAtHub } from '../src/sim/skip';
import { World } from '../src/sim/world';

// The Yards and Free Ports as one hub (content/hubs.ts, `?hubs=yards`, owner 19 December 2026: the six-region map): through the Slow
// Door straight to Yard Nine, which folds in the rest of the Yards and every stop of the Free Ports; its gate is dark until the first
// work order is aboard, Mirren's list is read and the yard's Sentinel is awake; then the Breaker, and the Tollgate after it.

const NO = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' } as const;

function yards(): { j: Journey; w: World } {
  const j = journeyAtHub(7, undefined, 'yards');
  j.status = 'sortie';
  const def = sortieDef(j);
  const w = new World(11, { mode: 'breakout', sortie: { ...def, pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, blockade: false, place: null, thren: 0, calloway: Infinity }, carry: j.carry });
  return { j, w };
}

function run(w: World, secs: number, done: () => boolean, at?: () => { x: number; z: number } | null): void {
  for (let i = 0; i < secs / STEP && !done(); i++) {
    const open = w.comms ?? w.call;
    if (open) w.answer(open.def.choices[0]!.id);
    const p = at ? at() : w.storyPlace;
    if (p) { w.ship.x = p.x + 3; w.ship.z = p.z; w.ship.vx = w.ship.vz = 0; }
    w.ship.invuln = 99;
    w.step(STEP, NO);
  }
}

/** Docks at the claim office and answers Ben Anand (content/berths.ts yards_anand): the first work order is hers either way. */
function meetAnand(w: World, yes: boolean): void {
  const p = w.bk!.port!;
  w.ship.x = p.x; w.ship.z = p.z; w.ship.vx = w.ship.vz = 0;
  for (let i = 0; i < 3 / STEP && w.phase !== 'dock'; i++) { w.ship.invuln = 99; w.step(STEP, NO); }
  expect(w.phase).toBe('dock');
  expect(w.berthDue()?.id).toBe('yards_anand');
  w.berthSeen('yards_anand', yes);
  w.undock();
  w.ship.invuln = 99;
  w.step(STEP, NO);
}

describe('the Yards and Free Ports as one hub system', () => {
  it('goes from the Slow Door straight to Yard Nine, then through the Breaker to the Tollgate', () => {
    const j = journeyAtHub(7, undefined, 'yards');
    expect(j.chart.systems.find((s) => s.id === j.at)!.name).toBe('Yard Nine');
    expect(j.dest).toBe(gateOf(j.chart, 4).id);
    // from the Breaker, the Free Ports are folded in: the only way on is the Tollgate
    j.at = gateOf(j.chart, 4).id; j.status = 'chart'; j.dest = null;
    expect(options(j).map((o) => o.to.id)).toEqual([gateOf(j.chart, 5).id]);
  });

  it('makes Yard Nine wide, with its claim office as the dock and the pier, Ninehaven and Torchwall as places', () => {
    const { w } = yards();
    expect(w.bk!.def.hub).toBe(HUBS.y_nine);
    expect(w.storyGoal().main).toBe(HUBS.y_nine!.question);
    const syms = Object.fromEntries(navPlaces(w).filter((p) => p.id.startsWith('poi:')).map((p) => [p.id, p.sym]));
    expect(syms).toEqual({ 'poi:f_mirren': 'signal', 'poi:f_nine': 'signal', 'poi:y_torch': 'hostile' });
    expect(navPlaces(w).find((p) => p.id === 'port')!.name).toBe('Kellern Claim Office');
  });

  it('keeps the Jump Gate dark until the work order is aboard, the Forty are read and the Sentinel is awake', () => {
    const { w } = yards();
    w.step(STEP, NO);
    // (he meets her at the claim office since 1 January 2027, with the first order in his hand)
    expect(w.gateWhy).toBe('meet Ben Anand at the claim office first');
    meetAnand(w, true);
    expect(w.flags.has('frag_workorder')).toBe(true);
    // the others are his favour: they spill out on her way to the pier (content/favours.ts orders)
    expect(w.stage?.def.id).toBe('orders');
    run(w, 5, () => false, () => null);
    expect(w.gateWhy).toBe('get Old Mirren’s list first');
    const pier = navPlaces(w).find((p) => p.id === 'poi:f_mirren')!;
    expect(hubBoard(w)!.now!.at).toMatchObject({ x: pier.x, z: pier.z });
    // the other work orders lie on the way there, one after another, each taken as she comes to it (all four stood on one spot and came
    // aboard in a tenth of a second, 25 December 2026)
    let left = Infinity;
    for (const n of [1, 2, 3, 4]) {
      run(w, 20, () => w.storyPlace?.def.id === `yn_order${n}`, () => null);
      const at = w.storyPlace!, togo = Math.hypot(at.x - pier.x, at.z - pier.z);
      expect(at.def.id).toBe(`yn_order${n}`);
      expect(left - togo).toBeGreaterThan(100);
      left = togo;
      expect(guideTarget(w)).toMatchObject({ x: at.x, z: at.z });
      expect(w.flags.has(`order_${n}`)).toBe(false);
      w.ship.x = at.x + 3; w.ship.z = at.z; w.ship.vx = w.ship.vz = 0;
      run(w, 1, () => w.flags.has(`order_${n}`), () => null);
      expect(w.flags.has(`order_${n}`)).toBe(true);
    }
    // ...and the pier is the course from there: nothing else leads her
    run(w, 1, () => false, () => null);
    expect(guideTarget(w)).toMatchObject({ x: pier.x, z: pier.z });
    // into the pier, then to Mirren's boat when it comes out
    run(w, 400, () => w.flags.has('frag_witnesses'), () => w.storyPlace ?? { x: pier.x, z: pier.z });
    expect(w.flags.has('frag_witnesses')).toBe(true);
    run(w, 5, () => false, () => null);
    expect(w.gateWhy).toBe('reactivate the Sentinel');
  });

  it('asks the Sentinel its questions, plays the night back, then closes the chapter', () => {
    const { w } = yards();
    for (const f of ['frag_workorder', 'orders_all', 'frag_witnesses', 'forty_held']) w.flags.add(f);
    w.step(STEP, NO);
    const rl = w.gateRelay!;
    const seen: string[] = [];
    let echoed = 0, shown = null as ReturnType<World['chapterPending']>;
    for (let i = 0; i < 500 / STEP && !shown; i++) {
      const open = w.comms ?? w.call;
      if (open) { seen.push(open.def.id); w.answer(open.def.id === 'board_yards_1' ? 'gates' : open.def.id === 'board_yards_2' ? 'forty' : open.def.choices[0]!.id); }
      if (!w.flags.has('relay_y_nine')) { w.ship.x = rl.x + 3; w.ship.z = rl.z; w.ship.vx = w.ship.vz = 0; }
      w.ship.invuln = 99;
      w.step(STEP, NO);
      echoed = Math.max(echoed, w.echoNow()?.length ?? 0);
      // (read between the systems, once the night has been played back)
      if (w.flags.has('echo_y_nine') && !w.echoNow()) shown = w.chapterPending();
    }
    expect(w.flags.has(boardAsked('y_nine'))).toBe(true);
    expect(seen.filter((x) => x.startsWith('board_'))).toEqual(['board_yards_1', 'board_yards_2']);
    expect(echoed).toBe(4);
    expect(shown!.question).toBe(HUBS.y_nine!.question);
    expect(shown!.told.every((x) => x.right)).toBe(true);
    expect(shown!.stood.map((s) => s.who)).toEqual(['Ben Anand', 'Old Mirren']);
    expect(shown!.nextQuestion).toBe(HUBS.h_forge!.question);
  });

  it('has Ben Anand at the claim office from the start, and only once', () => {
    const { w } = yards();
    (w as unknown as { phase: string }).phase = 'dock';
    expect(w.berthDue()!.id).toBe('yards_anand');
    w.berthSeen('yards_anand', true);
    expect(w.flags.has('frag_workorder')).toBe(true);
    expect(w.flags.has('orders_asked')).toBe(true);
    expect(w.berthDue()).toBeNull();
  });

  it('still has the first order if she tells him she can’t, and no trail of the rest', () => {
    const { w } = yards();
    w.step(STEP, NO);
    meetAnand(w, false);
    expect(w.flags.has('frag_workorder')).toBe(true);
    expect(w.stage?.def.id).not.toBe('orders');
    run(w, 3, () => false, () => null);
    expect(w.gateWhy).toBe('get Old Mirren’s list first');
    expect(w.storyPlace?.def.id).not.toBe('yn_order1');
  });
});
