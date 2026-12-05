import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { HUBS, poiFlag } from '../src/content/hubs';
import { gateOf } from '../src/sim/chart';
import { options, sortieDef, type Journey } from '../src/sim/journey';
import { journeyAtHub } from '../src/sim/skip';
import { World } from '../src/sim/world';
import { navPlaces } from '../src/sim/nav';
import { boardAsked } from '../src/content/board';

// The Drift Belt as a hub (content/hubs.ts, `?hubs=belt`, owner 5 December 2026: the Salvage Belt and the Drift Deep as one region):
// through the Rift straight to Kessler's Wreck, which folds in the Belt's stops, the Scrapgate and the Deep's; its gate is dark until
// Ada's recorder is cut free and the relay is awake; then the Slow Door.

const NO = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' } as const;

function belt(): { j: Journey; w: World } {
  const j = journeyAtHub(7, undefined, 'belt');
  j.status = 'sortie';
  const def = sortieDef(j);
  const w = new World(11, { mode: 'breakout', sortie: { ...def, pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, blockade: false, place: null, thren: 0, calloway: Infinity }, carry: j.carry });
  return { j, w };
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
  it('goes from the Rift straight to Kessler’s Wreck, and on from there to the Slow Door', () => {
    const j = journeyAtHub(7, undefined, 'belt');
    expect(j.chart.systems.find((s) => s.id === j.at)!.name).toBe('Kessler’s Wreck');
    expect(j.dest).toBe(gateOf(j.chart, 3).id);
    expect(gateOf(j.chart, 3).name).toBe('The Slow Door');
    j.dest = null;
    j.status = 'chart';
    expect(options(j).map((o) => o.to.name)).toEqual(['The Slow Door']);
  });

  it('makes Kessler’s Wreck wide, with the Scrap Exchange as its dock and its old stops as places off the line', () => {
    const { w } = belt();
    expect(w.bk!.def.hub).toBe(HUBS.b_kessler);
    expect(w.storyGoal().main).toBe(HUBS.b_kessler!.question);
    const syms = Object.fromEntries(navPlaces(w).filter((p) => p.id.startsWith('poi:')).map((p) => [p.id, p.sym]));
    expect(syms).toEqual({ 'poi:b_graveyard': 'signal', 'poi:d_lantern': 'signal', 'poi:b_tarik': 'signal', 'poi:d_still': 'hostile' });
    expect(navPlaces(w).find((p) => p.id === 'port')!.name).toBe('The Scrap Exchange');
    // she starts out in the open, not inside the dock's ring
    const port = w.bk!.port!;
    expect(Math.hypot(port.x - w.ship.x, port.z - w.ship.z)).toBeGreaterThan(400);
  });

  it('keeps the Jump Gate dark until Ada’s recorder is cut free and the relay is awake', () => {
    const { w } = belt();
    w.step(STEP, NO);
    expect(w.gateWhy).toBe('free the Aster’s recorder first');
    run(w, 300, () => w.flags.has('frag_blackbox'));
    expect(w.flags.has('frag_blackbox')).toBe(true);
    expect(w.flags.has('kessler_met')).toBe(true);
    run(w, 30, () => w.flags.has('ada_heard'), false);
    expect(w.flags.has('ada_heard')).toBe(true);
    expect(w.gateWhy).toBe('wake the relay');
  });

  it('asks the relay its handshake, plays the night back, then closes the chapter with who stood with her', () => {
    const { w } = belt();
    w.flags.add('frag_blackbox'); w.flags.add('kessler_met'); w.flags.add('ada_heard');
    w.step(STEP, NO);
    const rl = w.gateRelay!;
    const seen: string[] = [];
    let echoed = 0, shown = null as ReturnType<World['chapterDue']>;
    for (let i = 0; i < 400 / STEP && !shown; i++) {
      const open = w.comms ?? w.call;
      if (open) { seen.push(open.def.id); w.answer(open.def.id === 'board_belt_1' ? 'core' : open.def.id === 'board_belt_2' ? 'ada' : open.def.choices[0]!.id); }
      if (!w.flags.has('relay_b_kessler')) { w.ship.x = rl.x + 3; w.ship.z = rl.z; w.ship.vx = w.ship.vz = 0; }
      w.ship.invuln = 99;
      w.step(STEP, NO);
      echoed = Math.max(echoed, w.echoNow()?.length ?? 0);
      shown = w.chapterDue();
    }
    expect(w.flags.has(boardAsked('b_kessler'))).toBe(true);
    expect(seen.filter((x) => x.startsWith('board_'))).toEqual(['board_belt_1', 'board_belt_2']);
    expect(echoed).toBe(3);
    expect(w.flags.has('echo_b_kessler')).toBe(true);
    expect(shown).not.toBeNull();
    expect(shown!.question).toBe('Who helped close the gates?');
    expect(shown!.told).toEqual([{ said: 'In the core', right: true }, { said: 'Ada Aster, in her own words', right: true }]);
    expect(shown!.stood.map((s) => s.who)).toEqual(['Dov Kessler']);
    expect(shown!.nextQuestion).toBe('Who were the gate breakers built for?');
  });

  it('plays Lantern Mile and Hester’s rig from the old Drift Deep when she flies into them', () => {
    for (const script of ['d_lantern', 'd_still']) {
      const { w } = belt();
      const a = w.bk!.areas!.find((x) => x.script === script)!;
      w.ship.x = a.x; w.ship.z = a.z;
      run(w, 2, () => false, false);
      expect(w.flags.has(poiFlag(script))).toBe(true);
    }
  });

  it('has Kessler at the Scrap Exchange once the recorder is cut free', () => {
    const { w } = belt();
    (w as unknown as { phase: string }).phase = 'dock';
    expect(w.berthDue()).toBeNull();
    w.flags.add('frag_blackbox');
    const b = w.berthDue()!;
    expect(b.id).toBe('belt_kessler');
    w.berthSeen(b.id);
    expect(w.berthDue()).toBeNull();
  });
});
