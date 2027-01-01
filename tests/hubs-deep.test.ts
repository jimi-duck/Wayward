import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { HUBS } from '../src/content/hubs';
import { boardAsked } from '../src/content/board';
import { gateOf } from '../src/sim/chart';
import { sortieDef, type Journey } from '../src/sim/journey';
import { navPlaces } from '../src/sim/nav';
import { journeyAtHub } from '../src/sim/skip';
import { World } from '../src/sim/world';

// The Drift Deep as a hub (content/hubs.ts, `?hubs=deep`, owner 19 December 2026: the second half to the six-region map): the
// Deep joins the Belt's region as its second system. Through the Scrapgate straight to Lantern Mile, which folds in Longwater,
// the Quiet Ferry, Ninth Fold, Hushlight, Stillwater and Kindmere; its gate is dark until Ossie Raine has shown her the ring
// and the claim's Sentinel is awake; then the Slow Door. Ossie is at Kindmere's stores, and asks her to lead the warm thing off
// (content/favours.ts warm, 1 January 2027): led off, Walter hears her without the static.

const NO = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' } as const;

function deep(): { j: Journey; w: World } {
  const j = journeyAtHub(7, undefined, 'deep');
  j.status = 'sortie';
  const def = sortieDef(j);
  const w = new World(11, { mode: 'breakout', sortie: { ...def, pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, blockade: false, place: null, thren: 0, calloway: Infinity }, carry: j.carry });
  return { j, w };
}

/** Dock at Kindmere's stores and hear Ossie out. */
function meetOssie(w: World): void {
  const p = w.bk!.port!;
  w.ship.x = p.x; w.ship.z = p.z; w.ship.vx = w.ship.vz = 0;
  for (let i = 0; i < 3 / STEP && w.phase !== 'dock'; i++) { w.ship.invuln = 99; w.step(STEP, NO); }
  expect(w.phase).toBe('dock');
  expect(w.berthDue()!.id).toBe('deep_ossie');
  w.berthSeen('deep_ossie');
  w.undock();
  w.ship.invuln = 99;
  w.step(STEP, NO);
}

function run(w: World, secs: number, done: () => boolean, fly = true): void {
  for (let i = 0; i < secs / STEP && !done(); i++) {
    const open = w.comms ?? w.call;
    if (open) w.answer(open.def.choices[0]!.id);
    const sp = w.storyPlace;
    if (fly && sp) { w.ship.x = sp.x + 3; w.ship.z = sp.z; w.ship.vx = w.ship.vz = 0; }
    w.ship.invuln = 99;
    w.step(STEP, NO);
  }
}

describe('the Drift Deep as a hub system', () => {
  it('goes from the Scrapgate straight to Lantern Mile, and on from there to the Slow Door', () => {
    const j = journeyAtHub(7, undefined, 'deep');
    expect(j.chart.systems.find((s) => s.id === j.at)!.name).toBe('Lantern Mile');
    expect(j.dest).toBe(gateOf(j.chart, 3).id);
  });

  it('makes Lantern Mile wide, with Kindmere’s stores as its dock and its old stops as places off the line', () => {
    const { w } = deep();
    expect(w.bk!.def.hub).toBe(HUBS.d_lantern);
    expect(w.storyGoal().main).toBe(HUBS.d_lantern!.question);
    const syms = Object.fromEntries(navPlaces(w).filter((p) => p.id.startsWith('poi:')).map((p) => [p.id, p.sym]));
    expect(syms).toEqual({ 'poi:d_hush': 'signal', 'poi:d_still': 'hostile' });
    expect(navPlaces(w).find((p) => p.id === 'port')!.name).toBe('Kindmere Stores');
    const port = w.bk!.port!;
    expect(Math.hypot(port.x - w.ship.x, port.z - w.ship.z)).toBeGreaterThan(400);
  });

  it('keeps the Jump Gate dark until Ossie has shown her the ring, the warm thing is led off and the Sentinel is awake', () => {
    const { w } = deep();
    w.step(STEP, NO);
    expect(w.gateWhy).toBe('meet Ossie at Kindmere Stores first');
    meetOssie(w);
    expect(w.flags.has('ring_seen')).toBe(true);
    // her favour starts as she flies out: the warm thing, waiting in the rocks. Until it is led off, Walter can't hear her
    expect(w.stage?.def.id).toBe('warm');
    expect(w.gateWhy).toBe('lead the warm thing away first');
    expect(w.wakeRelay).toBeNull();
    const run0 = w.stage!.run!, rig = run0.points[1]!;
    for (let i = 0; i < 120 / STEP && !w.flags.has('warm_over'); i++) {
      // just ahead of it, all the way to the old rig
      if (w.comms) w.answer(w.comms.def.choices[0]!.id);
      const me = run0.at, d = Math.hypot(rig.x - me.x, rig.z - me.z) || 1;
      w.ship.x = me.x + ((rig.x - me.x) / d) * 60; w.ship.z = me.z + ((rig.z - me.z) / d) * 60; w.ship.vx = w.ship.vz = 0; w.ship.invuln = 99;
      w.step(STEP, NO);
    }
    expect(w.flags.has('friend_ossie')).toBe(true);
    w.step(STEP, NO);
    expect(w.gateWhy).toBe('reactivate the Sentinel');
    expect(w.wakeRelay).not.toBeNull();
  });

  it('leaves the static on the Sentinel until the warm thing is led off', () => {
    const { w } = deep();
    meetOssie(w);
    let burst = false;
    for (let i = 0; i < 40 / STEP && !burst; i++) { w.ship.invuln = 99; w.step(STEP, NO); burst = w.jammed; }
    expect(burst).toBe(true);
    w.flags.add('friend_ossie');
    for (let i = 0; i < 40 / STEP; i++) { w.ship.invuln = 99; w.step(STEP, NO); expect(w.jammed).toBe(false); }
  });

  it('asks the Sentinel its handshake, plays the night back, then closes the chapter', () => {
    const { w } = deep();
    w.flags.add('ring_seen'); w.flags.add('berth_deep_ossie'); w.flags.add('warm_over'); w.flags.add('friend_ossie'); w.flags.add('rig_held');
    w.step(STEP, NO);
    const rl = w.gateRelay!;
    const seen: string[] = [];
    let echoed = 0, shown = null as ReturnType<World['chapterPending']>;
    for (let i = 0; i < 500 / STEP && !shown; i++) {
      const open = w.comms ?? w.call;
      if (open) { seen.push(open.def.id); w.answer(open.def.id === 'board_deep_1' ? 'ring' : open.def.id === 'board_deep_2' ? 'people' : open.def.choices[0]!.id); }
      if (!w.flags.has('relay_d_lantern')) { w.ship.x = rl.x + 3; w.ship.z = rl.z; w.ship.vx = w.ship.vz = 0; }
      w.ship.invuln = 99;
      w.step(STEP, NO);
      echoed = Math.max(echoed, w.echoNow()?.length ?? 0);
      // (read between the systems, once the night has been played back)
      if (w.flags.has('echo_d_lantern') && !w.echoNow()) shown = w.chapterPending();
    }
    expect(w.flags.has(boardAsked('d_lantern'))).toBe(true);
    expect(seen.filter((x) => x.startsWith('board_'))).toEqual(['board_deep_1', 'board_deep_2']);
    expect(echoed).toBe(4);
    expect(shown).not.toBeNull();
    expect(shown!.question).toBe('What shape do the closed gates make?');
    expect(shown!.told.every((x) => x.right)).toBe(true);
    expect(shown!.stood.map((s) => s.who)).toEqual(['Ossie Raine', 'Hester']);
    expect(shown!.nextQuestion).toBe(HUBS.y_nine!.question);
  });

  it('has Ossie at Kindmere’s stores from the start, and only once', () => {
    const { w } = deep();
    (w as unknown as { phase: string }).phase = 'dock';
    expect(w.berthDue()!.id).toBe('deep_ossie');
    w.berthSeen('deep_ossie');
    expect(w.berthDue()).toBeNull();
  });
});
