import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { HUBS } from '../src/content/hubs';
import { boardAsked } from '../src/content/board';
import { BERTHS } from '../src/content/berths';
import { options, sortieDef, type Journey } from '../src/sim/journey';
import { navPlaces } from '../src/sim/nav';
import { guideTarget } from '../src/sim/guide';
import { hubBoard } from '../src/sim/hubboard';
import { journeyAtHub } from '../src/sim/skip';
import { trafficPlan } from '../src/sim/traffic';
import { World } from '../src/sim/world';

// The Last Lanes as one hub (content/hubs.ts, `?hubs=last`, owner 19 December 2026: the six-region map): through the Seam straight
// to the Last Toll, with Lastlight and Oren's three lights folded in. Its gate is dark until she has answered Oren's three questions at his
// booth, followed the three lights they switch on, and woken the chorus Sentinel; then Wane Rest, and the Threshold. (The questions were out
// at the lights, one at each, until 1 January 2027: content/berths.ts last_oren.)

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

  it('makes the Last Toll wide, with Dusk Mark off to the side and Oren’s three lights on her line, all dark', () => {
    const { w } = last();
    expect(w.bk!.def.hub).toBe(HUBS.l_toll);
    expect(w.storyGoal().main).toBe(HUBS.l_toll!.question);
    const syms = Object.fromEntries(navPlaces(w).filter((p) => p.id.startsWith('poi:')).map((p) => [p.id, p.sym]));
    expect(syms).toEqual({ 'poi:l_dusk': 'hostile' });
    const b = w.bk!, L = Math.hypot(b.lane.x, b.lane.z), lamps = b.sights!.filter((x) => x.look === 'lamp');
    const along = (p: { x: number; z: number }) => (p.x * b.lane.x + p.z * b.lane.z) / L, aside = (p: { x: number; z: number }) => Math.abs(p.x * b.lane.z - p.z * b.lane.x) / L;
    // one after another from his booth to the gate, each nearer her line than the last
    expect(lamps.map((x) => x.lit)).toEqual(['light_1', 'light_2', 'light_3']);
    expect([along(b.port!), ...lamps.map(along), L]).toEqual([along(b.port!), ...lamps.map(along), L].sort((x, y) => x - y));
    expect(lamps.map(aside)).toEqual(lamps.map(aside).sort((x, y) => y - x));
    expect(lamps.some((x) => w.flags.has(x.lit!))).toBe(false);
  });

  it('is a quiet one: no Custody patrol flies up to look her over', () => {
    expect(trafficPlan(last().w)!.patrols).toBe(false);
  });

  it('asks Oren’s three questions at his booth, and what she says is what he writes down', () => {
    const oren = BERTHS.find((b) => b.id === 'last_oren')!, asks = oren.lines.filter((l) => l.ask).map((l) => l.ask!);
    expect(asks.map((a) => a.length)).toEqual([2, 2, 3]);
    // every answer there is, and no other: one from each question, and a light for each
    const picks = asks[0]!.flatMap((_, a) => asks[1]!.flatMap((__, b) => asks[2]!.map((___, c) => [a, b, c])));
    for (const pick of picks) {
      const { w } = last(), dock = w.bk!.port!;
      w.step(STEP, NO);
      expect(w.gateWhy).toBe('meet the toll keeper first');
      expect(guideTarget(w)).toMatchObject({ x: dock.x, z: dock.z });
      run(w, 60, () => w.phase === 'dock', () => dock);
      expect(w.berthDue()?.id).toBe('last_oren');
      w.berthSeen('last_oren', pick);
      for (const [i, q] of asks.entries()) for (const [k, a] of q.entries()) for (const f of a.sets) if (!f.startsWith('light_') && f !== 'oren_asked') expect(w.flags.has(f), `${pick.join()} ${f}`).toBe(k === pick[i]);
      for (const f of ['oren_asked', 'light_1', 'light_2', 'light_3']) expect(w.flags.has(f), f).toBe(true);
      run(w, 1, () => false, () => null);
      expect(w.gateWhy).toBe('follow Oren’s lights first');
    }
  });

  it('leads her to the gate by the lights, one after another, and a light gone by wide is as good as reached', () => {
    for (const wide of [false, true]) {
      const { w } = last();
      for (const f of ['oren_asked', 'berth_last_oren', 'light_1', 'light_2', 'light_3']) w.flags.add(f);
      // (past the arrival, and on her way)
      run(w, 12, () => false, () => ({ x: 0, z: 0 }));
      const b = w.bk!, L = Math.hypot(b.lane.x, b.lane.z), ux = b.lane.x / L, uz = b.lane.z / L;
      for (const n of [1, 2, 3]) {
        const lamp = b.sights!.find((x) => x.id === `lt_lamp${n}`)!;
        expect(guideTarget(w), `light ${n}`).toMatchObject({ x: lamp.x, z: lamp.z });
        expect(hubBoard(w)!.now!.at).toMatchObject({ x: lamp.x, z: lamp.z });
        expect(w.flags.has(`lamp_${n}`)).toBe(false);
        // (wide: 200 off it to the side, and past it toward the gate)
        const on = wide ? 40 : 5, off = wide ? 200 : 0;
        run(w, 0.5, () => false, () => ({ x: lamp.x + ux * on - uz * off, z: lamp.z + uz * on + ux * off }));
        expect(w.flags.has(`lamp_${n}`), `light ${n}${wide ? ', wide' : ''}`).toBe(true);
      }
      run(w, 1, () => false, () => b.sights!.find((x) => x.id === 'lt_lamp3')!);
      expect(w.gateWhy).toBe('reactivate the Sentinel');
    }
  });

  // (the plan, 1 January 2027: "halfway along, ADA-1 asks what she is to you, and nothing interrupts". On a flag alone it sat waiting on the
  // desk, which opens nothing while the lights are still to follow, and came at the gate a second before the Governor: 2 January 2027)
  it('has ADA-1 ask her question at his second light, before she has reached the third, and with nobody talking over it', () => {
    const { w } = last();
    // (a locked gate turning people away is heard once a journey, a long way before this)
    for (const f of ['oren_asked', 'berth_last_oren', 'light_1', 'light_2', 'light_3', 'gov_pass_seen']) w.flags.add(f);
    const b = w.bk!, lamp = (n: number) => b.sights!.find((x) => x.id === `lt_lamp${n}`)!, heard: string[] = [];
    const fly = (secs: number, to: { x: number; z: number }, done: () => boolean) => {
      for (let i = 0; i < secs / STEP && !done(); i++) {
        const s = w.ship, d = Math.hypot(to.x - s.x, to.z - s.z) || 1, v = Math.min(25, d / STEP);
        s.vx = (to.x - s.x) / d * v; s.vz = (to.z - s.z) / d * v; s.invuln = 99;
        w.step(STEP, NO);
        for (const e of w.events.splice(0)) if (e.type === 'ping' && w.flags.has('lamp_1')) heard.push(e.id);
      }
    };
    // from short of the first light, on past it, at a hauler's pace
    w.ship.x = lamp(1).x * 0.8; w.ship.z = lamp(1).z * 0.8;
    fly(12, w.ship, () => false);
    fly(60, lamp(1), () => w.flags.has('lamp_1'));
    fly(60, lamp(2), () => !!w.comms);
    expect([w.comms?.def.id, w.flags.has('lamp_2'), w.flags.has('lamp_3')]).toEqual(['story_implant', true, false]);
    expect(heard).toEqual([]);
    w.answer(w.comms!.def.choices[0]!.id);
    fly(60, lamp(3), () => w.flags.has('lamp_3'));
    expect(w.flags.has('lamp_3')).toBe(true);
    // (her own answer to what Juno said, and no other voice)
    expect(heard.filter((id) => !id.startsWith('radio_'))).toEqual([]);
  });

  it('asks the Sentinel its questions, plays the last crossing back, then closes the chapter', () => {
    const { w } = last();
    for (const f of ['light_1', 'light_2', 'light_3', 'oren_asked', 'berth_last_oren', 'lamp_1', 'lamp_2', 'lamp_3', 'implant_kept']) w.flags.add(f);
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
