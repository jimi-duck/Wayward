import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { HUBS } from '../src/content/hubs';
import { gateOf } from '../src/sim/chart';
import { sortieDef, type Journey } from '../src/sim/journey';
import { journeyAtHub } from '../src/sim/skip';
import { World } from '../src/sim/world';
import { navPlaces } from '../src/sim/nav';
import { boardAsked } from '../src/content/board';

// The Salvage Belt as a hub (content/hubs.ts, `?hubs=belt`, owner 5 December 2026): through the Rift straight to Kessler's Wreck,
// which folds in Breakwater, the Scrap Exchange, the Graveyard, Kiln and Tarik's Lamps; its gate is dark until she has met Dov at the
// Scrap Exchange, Ada's recorder is cut free and the relay is awake; then the Scrapgate. Dov asks her to keep Custody off while he cuts
// (content/favours.ts recorder, 1 January 2027); said no, he cuts it out on his own.

const NO = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' } as const;

function belt(): { j: Journey; w: World } {
  const j = journeyAtHub(7, undefined, 'belt');
  j.status = 'sortie';
  const def = sortieDef(j);
  const w = new World(11, { mode: 'breakout', sortie: { ...def, pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, blockade: false, place: null, thren: 0, calloway: Infinity }, carry: j.carry });
  return { j, w };
}

/** Dock at the Scrap Exchange and hear Dov out. */
function meetDov(w: World): void {
  const p = w.bk!.port!;
  w.ship.x = p.x; w.ship.z = p.z; w.ship.vx = w.ship.vz = 0;
  for (let i = 0; i < 3 / STEP && w.phase !== 'dock'; i++) { w.ship.invuln = 99; w.step(STEP, NO); }
  expect(w.phase).toBe('dock');
  const b = w.berthDue()!;
  expect(b.id).toBe('belt_dov');
  w.berthSeen(b.id);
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

describe('the Salvage Belt as a hub system', () => {
  it('goes from the Rift straight to Kessler’s Wreck, and on from there to the Scrapgate', () => {
    const j = journeyAtHub(7, undefined, 'belt');
    expect(j.chart.systems.find((s) => s.id === j.at)!.name).toBe('Kessler’s Wreck');
    expect(j.dest).toBe(gateOf(j.chart, 2).id);
  });

  it('makes Kessler’s Wreck wide, with the Scrap Exchange as its dock and its old stops as places off the line', () => {
    const { w } = belt();
    expect(w.bk!.def.hub).toBe(HUBS.b_kessler);
    expect(w.storyGoal().main).toBe(HUBS.b_kessler!.question);
    const syms = Object.fromEntries(navPlaces(w).filter((p) => p.id.startsWith('poi:')).map((p) => [p.id, p.sym]));
    expect(syms).toEqual({ 'poi:b_graveyard': 'signal', 'poi:b_kiln': 'hostile', 'poi:b_tarik': 'signal' });
    expect(navPlaces(w).find((p) => p.id === 'port')!.name).toBe('The Scrap Exchange');
    // she starts out in the open, not inside the dock's ring
    const port = w.bk!.port!;
    expect(Math.hypot(port.x - w.ship.x, port.z - w.ship.z)).toBeGreaterThan(400);
  });

  it('keeps the Jump Gate dark until she has met Dov, Ada’s recorder is cut free and the Sentinel is awake', () => {
    const { w } = belt();
    w.step(STEP, NO);
    expect(w.gateWhy).toBe('meet Dov at the Scrap Exchange first');
    meetDov(w);
    expect(w.gateWhy).toBe('free Ada’s recorder first');
    // his favour starts as she flies out: Custody's crew against his tug, at Ada's old ship
    expect(w.stage?.def.id).toBe('recorder');
    run(w, 300, () => w.flags.has('frag_blackbox'));
    expect(w.flags.has('recorder_cut')).toBe(true);
    expect(w.flags.has('frag_blackbox')).toBe(true);
    run(w, 60, () => w.flags.has('ada_heard'), false);
    expect(w.flags.has('ada_heard')).toBe(true);
    expect(w.gateWhy).toBe('reactivate the Sentinel');
  });

  it('still has the recorder if Custody gets Dov’s tug, and goes on without him', () => {
    const { w } = belt();
    w.step(STEP, NO);
    meetDov(w);
    expect(w.stage?.def.id).toBe('recorder');
    w.aliens.splice(w.aliens.findIndex((a) => a.ward?.tag === 'Dov’s tug'), 1);
    run(w, 3, () => w.flags.has('recorder_over'), false);
    expect(w.flags.has('recorder_over')).toBe(true);
    run(w, 300, () => w.flags.has('ada_heard'));
    expect(w.flags.has('frag_blackbox')).toBe(true);
    expect(w.flags.has('friend_dov')).toBe(false);
    expect(w.gateWhy).toBe('reactivate the Sentinel');
  });

  it('asks the Sentinel its handshake, plays the night back, then closes the chapter with who stood with her', () => {
    const { w } = belt();
    w.flags.add('berth_belt_dov'); w.flags.add('frag_blackbox'); w.flags.add('friend_dov'); w.flags.add('ada_heard');
    w.step(STEP, NO);
    const rl = w.gateRelay!;
    const seen: string[] = [];
    let echoed = 0, shown = null as ReturnType<World['chapterPending']>;
    for (let i = 0; i < 400 / STEP && !shown; i++) {
      const open = w.comms ?? w.call;
      if (open) { seen.push(open.def.id); w.answer(open.def.id === 'board_belt_1' ? 'core' : open.def.id === 'board_belt_2' ? 'ada' : open.def.choices[0]!.id); }
      if (!w.flags.has('relay_b_kessler')) { w.ship.x = rl.x + 3; w.ship.z = rl.z; w.ship.vx = w.ship.vz = 0; }
      w.ship.invuln = 99;
      w.step(STEP, NO);
      echoed = Math.max(echoed, w.echoNow()?.length ?? 0);
      // (read between the systems, once the night has been played back)
      if (w.flags.has('echo_b_kessler') && !w.echoNow()) shown = w.chapterPending();
    }
    expect(w.flags.has(boardAsked('b_kessler'))).toBe(true);
    expect(seen.filter((x) => x.startsWith('board_'))).toEqual(['board_belt_1', 'board_belt_2']);
    expect(echoed).toBe(3);
    expect(w.flags.has('echo_b_kessler')).toBe(true);
    expect(shown).not.toBeNull();
    expect(shown!.question).toBe('Who helped shut the gates?');
    expect(shown!.told).toEqual([{ said: 'No. The order came from the core.', right: true }, { said: 'Ada Aster. She said so herself.', right: true }]);
    expect(shown!.stood.map((s) => s.who)).toEqual(['Dov Kessler']);
    expect(shown!.nextQuestion).toBe('What shape do the closed gates make?');
  });

  it('has Dov at the Scrap Exchange from the start, and only once', () => {
    const { w } = belt();
    (w as unknown as { phase: string }).phase = 'dock';
    const b = w.berthDue()!;
    expect(b.id).toBe('belt_dov');
    w.berthSeen(b.id);
    expect(w.berthDue()).toBeNull();
  });
});
