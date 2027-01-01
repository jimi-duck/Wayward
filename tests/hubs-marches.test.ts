import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { HUBS, poiFlag } from '../src/content/hubs';
import { berthLines } from '../src/content/berths';
import { gateOf } from '../src/sim/chart';
import { options, plot, sortieDef, type Journey } from '../src/sim/journey';
import { journeyAtHub } from '../src/sim/skip';
import { World } from '../src/sim/world';
import { navPlaces } from '../src/sim/nav';
import { boardAsked } from '../src/content/board';
import { residentSaid } from '../src/sim/residents';

// The Marches as a hub (content/hubs.ts, `?hubs=kessel`, owner 4 December 2026): through the Narrows straight to Kessel Hold, which
// folds in Wake, Tamsin Field, the Long Walk, Gannet Reach and Sallow Port; its gate is dark until she has met Councillor Oduya at the
// Claim Hall (1 January 2027: a call, a card at the council's rigs and a dock scene are one scene now), walked the Drift to it and woken
// its Sentinel; then the Rift.

const NO = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' } as const;

/** The journey flying into Kessel Hold, and the world there with a quiet sky. */
function kessel(): { j: Journey; w: World } {
  const j = journeyAtHub(7, undefined, 'kessel');
  j.status = 'sortie';
  const def = sortieDef(j);
  const w = new World(11, { mode: 'breakout', sortie: { ...def, pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, blockade: false, place: null, thren: 0, calloway: Infinity }, carry: j.carry });
  return { j, w };
}

/** Dock at the Claim Hall and hear Councillor Oduya out. */
function meetOduya(w: World): void {
  const p = w.bk!.port!;
  w.ship.x = p.x; w.ship.z = p.z; w.ship.vx = w.ship.vz = 0;
  for (let i = 0; i < 3 / STEP && w.phase !== 'dock'; i++) { w.ship.invuln = 99; w.step(STEP, NO); }
  expect(w.phase).toBe('dock');
  expect(w.berthDue()?.id).toBe('kessel_oduya');
  w.berthSeen('kessel_oduya');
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

describe('the Marches as a hub system', () => {
  it('goes from the Narrows straight to Kessel Hold, and on from there to the Rift', () => {
    const j = journeyAtHub(7, undefined, 'kessel');
    expect(j.chart.systems.find((s) => s.id === j.at)!.name).toBe('Kessel Hold');
    expect(j.dest).toBe(gateOf(j.chart, 1).id);
    j.dest = null;
    j.status = 'chart';
    expect(options(j).map((o) => o.to.id)).toEqual([gateOf(j.chart, 1).id]);
    expect(plot(j, gateOf(j.chart, 1).id)).toBe(true);
  });

  it('makes Kessel Hold wide, with its old stops as places off the line', () => {
    const { w } = kessel();
    expect(w.bk!.def.hub).toBe(HUBS.m_kessel);
    expect(w.storyGoal().main).toBe('Who will stand by you?');
    const syms = Object.fromEntries(navPlaces(w).filter((p) => p.id.startsWith('poi:')).map((p) => [p.id, p.sym]));
    expect(syms).toEqual({ 'poi:m_tamsin': 'hostile', 'poi:m_walk': 'signal', 'poi:m_gannet': 'hostile' });
    expect(navPlaces(w).find((p) => p.id === 'port')!.name).toBe('The Claim Hall');
  });

  it('keeps the Jump Gate dark until she has met Oduya, Ma Saffi has read her names, the Drift are at the gate and the Sentinel is awake', () => {
    const { w } = kessel();
    w.step(STEP, NO);
    expect(w.gateWhy).toBe('meet Councillor Oduya at the Claim Hall first');
    meetOduya(w);
    expect(w.flags.has('moot_heard')).toBe(true);
    // (the Sentinel asks where the ships it turned away went: only Ma Saffi's names answer that)
    run(w, 2, () => false, false);
    expect(w.gateWhy).toBe('find Ma Saffi first');
    w.flags.add('frag_manifests');
    run(w, 2, () => false, false);
    // (and Frank sees who he turned away: the families walk to the gate with her)
    expect(w.gateWhy).toBe('walk the Drift to the gate first');
    expect(w.stage?.def.id).toBe('drift_walk');
    w.flags.add('drift_walk_over');
    run(w, 1, () => false, false);
    expect(w.gateWhy).toBe('reactivate the Sentinel');
    w.flags.add('relay_m_kessel');
    const g = w.bk!.lane;
    w.ship.x = g.x; w.ship.z = g.z;
    run(w, 3, () => w.bk!.jumpT >= 0, false);
    expect(w.bk!.jumpT).toBeGreaterThanOrEqual(0);
  });

  it('plays a place’s old script when she flies into it', () => {
    const { w } = kessel();
    const walk = w.bk!.areas!.find((a) => a.script === 'm_walk')!;
    w.ship.x = walk.x; w.ship.z = walk.z;
    run(w, 2, () => false, false);
    expect(w.flags.has(poiFlag('m_walk'))).toBe(true);
    w.ship.x = 0; w.ship.z = 0;
    run(w, 1, () => false, false);
    expect(w.seenPlaces().some((p) => p.kind === 'poi' && p.name === 'The Long Walk')).toBe(true);
  });

  it('asks the Sentinel its handshake, plays the night back, then closes the chapter with who stood with her', () => {
    const { w } = kessel();
    w.flags.add('moot_heard'); w.flags.add('pact_holdfast'); w.flags.add('drift_walked'); w.flags.add('friend_drift'); w.flags.add('frag_manifests');
    w.step(STEP, NO);
    const rl = w.gateRelay!;
    const seen: string[] = [];
    let echoed = 0, shown = null as ReturnType<World['chapterPending']>;
    for (let i = 0; i < 400 / STEP && !shown; i++) {
      const open = w.comms ?? w.call;
      if (open) { seen.push(open.def.id); w.answer(open.def.id === 'board_kessel_1' ? 'routed' : open.def.id === 'board_kessel_2' ? 'custody' : open.def.choices[0]!.id); }
      if (!w.flags.has('relay_m_kessel')) { w.ship.x = rl.x + 3; w.ship.z = rl.z; w.ship.vx = w.ship.vz = 0; }
      w.ship.invuln = 99;
      w.step(STEP, NO);
      echoed = Math.max(echoed, w.echoNow()?.length ?? 0);
      // (read between the systems, once the night has been played back)
      if (w.flags.has('echo_m_kessel') && !w.echoNow()) shown = w.chapterPending();
    }
    expect(w.flags.has(boardAsked('m_kessel'))).toBe(true);
    // (it saw her walk the Drift to its gate, so the one she got wrong is asked once more: content/board.ts SEEN)
    expect(seen.filter((x) => x.startsWith('board_'))).toEqual(['board_kessel_1', 'board_kessel_2', 'board_kessel_2']);
    expect(echoed).toBe(5);
    expect(w.flags.has('echo_m_kessel')).toBe(true);
    expect(shown).not.toBeNull();
    expect(shown!.question).toBe(HUBS.m_kessel!.question);
    expect(shown!.told).toEqual([{ said: 'No. None of them made it home.', right: true }, { said: 'Custody did it, from outside.', right: false }]);
    expect(shown!.stood.map((s) => s.who)).toEqual(['Councillor Oduya', 'Ma Saffi']);
    expect(shown!.nextQuestion).toBe(HUBS.b_kessler!.question);
  });

  it('meets her once: the council is with her from one scene at the dock, and no card or call goes with it', () => {
    const { w } = kessel();
    // (the council is moored where she can see it, a sight to fly by, never a stop: content/hubs.ts)
    expect(w.bk!.sights!.find((x) => x.id === 'mk_council')?.look).toBe('moot');
    meetOduya(w);
    for (const f of ['moot_heard', 'pact_holdfast', 'oduya_name']) expect(w.flags.has(f), f).toBe(true);
    const opened: string[] = [];
    for (let i = 0; i < 20 / STEP; i++) { const open = w.comms ?? w.call; if (open) { opened.push(open.def.id); w.answer(open.def.choices[0]!.id); } w.ship.invuln = 99; w.ship.x = w.bk!.port!.x + 30; w.ship.z = w.bk!.port!.z; w.step(STEP, NO); }
    expect(opened).toEqual([]);
    expect(w.floor.log.filter((l) => /oduya/i.test(l.id) || l.id.startsWith('cue_mk')).map((l) => l.id)).toEqual([]);
    (w as unknown as { phase: string }).phase = 'dock';
    expect(w.berthDue()).toBeNull();
  });

  it('picks a journey saved after the old card up where it stands: she has the council, and Oduya has the rest to say', () => {
    const { w } = kessel();
    w.flags.add('moot_heard'); w.flags.add('pact_holdfast'); w.flags.add('frag_manifests');
    w.step(STEP, NO);
    // (the gate has what it asked for, so the dock is no longer on her way)
    expect(w.gateWhy).not.toMatch(/Oduya/);
    (w as unknown as { phase: string }).phase = 'dock';
    const b = w.berthDue()!, lines = berthLines(b, w.flags).map((l) => l.text).join(' ');
    expect(b.id).toBe('kessel_oduya');
    expect(lines).not.toMatch(/whole council|go and find Ma Saffi/);
    expect(lines).toMatch(/My mother was on an ore ship/);
  });
});

// the Voice, seen (owner, 6 December 2026; sim/residents.ts): drones pick at the Sentinel's mast, ADA-1 names them once, they go when it wakes
describe('who lives in Kessel Hold', () => {
  it('has Voice drones at the Sentinel that keep to themselves, named once, gone once it is awake', () => {
    const { w } = kessel();
    w.step(STEP, NO);
    const drones = () => w.aliens.filter((a) => a.ward?.tag === 'Drones on the Sentinel');
    expect(drones().length).toBe(2);
    expect(drones().every((a) => a.ward!.temper === 'wary')).toBe(true);
    const d = drones()[0]!;
    w.ship.x = d.x + 60; w.ship.z = d.z; w.ship.vx = w.ship.vz = 0;
    for (let i = 0; i < 2 / STEP; i++) { w.ship.invuln = 99; w.step(STEP, NO); }
    expect(w.flags.has(residentSaid('m_kessel', 0))).toBe(true);
    w.flags.add('relay_m_kessel');
    w.step(STEP, NO);
    expect(drones().length).toBe(0);
  });
});

// the world answers (owner, 11 December 2026; content/script/answers.ts): with the Narrows awake, Doris says so here, and nobody else (1 January 2027)
describe('the world answering in Kessel Hold', () => {
  it('has Doris give the news of the Narrows, once the arrival’s quiet is over', () => {
    const { j } = kessel();
    j.carry.flags.push('relay_narrows');
    const def = sortieDef(j);
    const w = new World(11, { mode: 'breakout', sortie: { ...def, pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, blockade: false, place: null, thren: 0, calloway: Infinity }, carry: j.carry });
    const heard = (id: string) => w.floor.log.some((l) => l.id === id);
    run(w, 90, () => heard('story_lan_kessel'));
    expect(heard('story_lan_kessel')).toBe(true);
  }, 30000);
});
