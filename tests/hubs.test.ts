import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { CHAPTERS, chapterView } from '../src/content/chapters';
import { HUBS, poiFlag } from '../src/content/hubs';
import { gateOf, sysById } from '../src/sim/chart';
import { hubsOn, joinHubs, newJourney, options, sortieDef, type Journey } from '../src/sim/journey';
import { migrate } from '../src/meta/save';
import { World } from '../src/sim/world';
import { journeyAtHub } from '../src/sim/skip';
import { SCRIPT } from '../src/content/script';
import { bearing, hubBoard } from '../src/sim/hubboard';
import { courseGuide, navPlaces, setCourse } from '../src/sim/nav';
import { guideTarget, storyTarget } from '../src/sim/guide';
import { BOARDS, boardAsked, boardFlag, SEEN, seenOf } from '../src/content/board';
import { CARD_BY_ID } from '../src/sim/comms';

const RIGHT: Record<string, string> = { board_halden_1: 'order', board_halden_2: 'lc' };

// The Reach as a hub system (content/hubs.ts, `?hubs`, owner 4 December 2026): Ringhold jumps straight to Halden's Reach, which folds
// in Northfold, Tallyhouse, Miners' Gap and Copperline as places off the line; its Jump Gate is dark until she has the order and has
// woken the relay; then the Narrows.

const NO = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' } as const;

const reach = (j: Journey) => j.chart.systems.filter((s) => s.col >= 1 && s.col <= 6).sort((a, b) => a.col - b.col);

/** A hub journey standing at a stop of the Reach (by column), as if flown there. */
function at(col: number, hubs = true): Journey {
  const j = newJourney(5, false, 'road', undefined, hubs);
  const line = reach(j).filter((s) => s.col <= col);
  j.trail = [j.chart.home, ...line.map((s) => s.id)];
  j.at = line[line.length - 1]!.id;
  j.status = 'chart';
  j.dest = null;
  j.carry.flags.push('archive_woke', 'ship_stolen', 'codes_passed', 'ilse_lead', 'restocked_halden');
  return j;
}

/** The world at Halden's Reach with a quiet sky. */
function halden(): World {
  const j = at(3);
  j.status = 'sortie';
  const def = sortieDef(j);
  return new World(11, { mode: 'breakout', sortie: { ...def, pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, blockade: false, place: null, thren: 0, calloway: Infinity }, carry: j.carry });
}

/** Run, answering any card with its first choice and flying to any story place that waits; stop when `done` says so. */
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

describe('the Reach as a hub system', () => {
  it('skips the stops the hub folds in', () => {
    const ring = at(1);
    expect(options(ring).map((o) => o.to.name)).toEqual(['Halden’s Reach']);
    const hr = at(3);
    expect(options(hr).map((o) => o.to.id)).toEqual([gateOf(hr.chart, 0).id]);
    // without ?hubs the road is as it was
    expect(options(at(1, false)).map((o) => o.to.name)).toEqual(['Northfold']);
  });

  it('makes Halden’s Reach wide, with its old stops as places off the line', () => {
    const w = halden();
    expect(w.bk!.def.hub).toBe(HUBS.halden);
    expect(Math.hypot(w.bk!.lane.x, w.bk!.lane.z)).toBeCloseTo(HUBS.halden!.lane, 0);
    const pois = w.seenPlaces().filter((p) => p.kind === 'poi').map((p) => p.name);
    expect(pois).toEqual(['Beacon']);
    expect(w.storyGoal().main).toBe('Who ordered the gates to be shut?');
    expect(w.storyGoal().quiet).toContain('2 places on the scan not visited');
  });

  it('keeps the Jump Gate dark until the order is in and the Sentinel is awake', () => {
    const w = halden();
    w.step(STEP, NO);
    expect(w.gateWhy).toBe('find the order first');
    run(w, 240, () => w.flags.has('frag_order') || w.flags.has('order_aboard'));
    expect(w.flags.has('frag_order') || w.flags.has('order_aboard')).toBe(true);
    run(w, 2, () => false, false);
    expect(w.gateWhy).toBe('reactivate the Sentinel');
    // at the gate it will not take her
    const g = w.bk!.lane;
    w.ship.x = g.x; w.ship.z = g.z;
    run(w, 3, () => false, false);
    expect(w.bk!.jumpT).toBeLessThan(0);
    // the relay woken, it does
    w.flags.add('relay_halden');
    w.ship.x = g.x; w.ship.z = g.z;
    run(w, 3, () => w.bk!.jumpT >= 0, false);
    expect(w.bk!.jumpT).toBeGreaterThanOrEqual(0);
  });

  it('never leaves the marker on Kellern’s dock for a job that is not coming (owner, 13 December 2026: no waiting rooms)', () => {
    const w = halden();
    w.flags.add('restocked_halden'); w.flags.add('stores_taught');
    const port = w.bk!.port!;
    for (let i = 0; i < Math.round(4 / STEP); i++) { w.ship.x = port.x + 2; w.ship.z = port.z; w.ship.vx = w.ship.vz = 0; w.ship.invuln = 99; w.step(STEP, NO); if (w.comms ?? w.call) w.answer((w.comms ?? w.call)!.def.choices[0]!.id); }
    // Brook's transport is dealt in the dock's place, but waits for its story card: it is not a job to wait for here
    if (w.areaJobWaits) expect(w.stage?.begun).toBe(true);
    expect(guideTarget(w)?.kind).not.toBe('port');
  });

  it('plays a place’s old script when she flies into it', () => {
    const w = halden();
    const gap = w.bk!.areas!.find((a) => a.script === 'branford')!;
    w.ship.x = gap.x; w.ship.z = gap.z;
    // Hester's opener is the Gap's old script
    let heard = false;
    run(w, 90, () => (heard ||= w.events.some((e) => e.type === 'ping' && e.text.includes('Hester here'))), false);
    expect(w.flags.has(poiFlag('branford'))).toBe(true);
    expect(heard).toBe(true);
    // the place now goes by its name on the scan
    w.ship.x = 0; w.ship.z = 0;
    run(w, 1, () => false, false);
    expect(w.seenPlaces().some((p) => p.kind === 'poi' && p.name === 'Miners’ Gap')).toBe(true);
  });

  it('has Brook give her the books at the fuel dock and send her to Ilse, with no Tallyhouse to fly to', () => {
    const w = halden();
    expect(w.bk!.areas!.some((a) => a.script === 'marlow')).toBe(false);
    w.flags.delete('ilse_lead');
    w.berthSeen('halden_dock');
    for (const f of ['ilse_lead', 'frag_ledger', 'brook_met', 'clue_sig_reach']) expect(w.flags.has(f), f).toBe(true);
  });

  it('deals a place’s old job in person when she flies into it, and hands back each job met', () => {
    const w = halden();
    expect(w.bk!.def.areaJobs?.branford?.sit).toBe('pirate_toll');
    // Northfold has no place of its own, so its job (the Quiet Line's first) rings on arrival, as a stop's would
    expect(w.stage?.def.id).toBe('nothing_to_declare');
    const gap = w.bk!.areas!.find((a) => a.script === 'branford')!;
    w.ship.x = gap.x; w.ship.z = gap.z;
    run(w, 2, () => false, false);
    expect(w.stage?.def.id).toBe('pirate_toll');
    expect(Math.hypot(w.stage!.x - gap.x, w.stage!.z - gap.z)).toBeLessThan(1);
    // on to the dock: Brook's transport is there on the chart, but it is a story's own scene, and waits for his card (25 December 2026)
    const dock = w.bk!.areas!.find((a) => a.script === 'copperline')!;
    expect(w.bk!.def.areaJobs?.copperline?.sit).toBe('brook_transport');
    w.ship.x = dock.x; w.ship.z = dock.z;
    run(w, 2, () => false, false);
    expect(w.stage?.def.id).toBe('pirate_toll');
    // back at the Gap, the toll is not dealt twice
    const toll = w.stage;
    w.ship.x = gap.x; w.ship.z = gap.z;
    run(w, 2, () => false, false);
    expect(w.stage).toBe(toll);
  });

  it('lists what the dark gate needs, and where, with the places not yet visited', () => {
    const w = halden();
    const b = hubBoard(w)!;
    expect(b.steps.map((x) => x.text)).toEqual(['Restock and refit at Kellern Fuel Dock', 'Find the order', 'Reactivate the Sentinel']);
    expect(b.steps[0]!.done).toBe(true);
    expect(b.now?.text).toBe('Find the order');
    expect(b.steps[2]!.at?.name).toBe('Gate Sentinel');
    expect(b.places.map((p) => p.name)).toEqual(['Kellern Fuel Dock', 'Beacon']);
    // the beacon lies to starboard of her line
    const be = w.bk!.areas!.find((a) => a.script === 'branford')!;
    expect(bearing(w, be.x, be.z)).toBeGreaterThan(0);
    w.flags.add('order_aboard');
    expect(hubBoard(w)!.now?.text).toBe('Reactivate the Sentinel');
    w.flags.add('relay_halden');
    const open = hubBoard(w)!;
    expect(open.open).toBe(true);
    expect(open.now?.text).toBe('Fly through the Jump Gate');
  });

  it('lists the system’s places for the Navigation screen, each with its symbol, the objective first', () => {
    const w = halden();
    const list = navPlaces(w);
    expect(list[0]!.objective).toBe(true);
    const sym = Object.fromEntries(list.map((p) => [p.id, p.sym]));
    expect(sym).toMatchObject({ port: 'dock', 'poi:branford': 'hostile', lane: 'story', relay: 'story' });
    expect(list.find((p) => p.id === 'poi:branford')!.zone).toBeGreaterThan(0);
    // the dark gate says why
    expect(list.find((p) => p.id === 'lane')!.why).toBeTruthy();
    // once she has been there, a place is named
    w.flags.add(poiFlag('branford'));
    expect(navPlaces(w).find((p) => p.id === 'poi:branford')!.seen).toBe(true);
  });

  it('leads the HUD to the course she sets, the story keeps its objective, and the course clears when she gets there', () => {
    const w = halden();
    const story = storyTarget(w)!;
    setCourse(w, 'poi:branford');
    const be = w.bk!.areas!.find((a) => a.script === 'branford')!;
    expect(guideTarget(w)).toMatchObject({ x: be.x, z: be.z, sym: 'hostile' });
    expect(storyTarget(w)).toMatchObject({ x: story.x, z: story.z });
    w.ship.x = be.x; w.ship.z = be.z;
    expect(courseGuide(w)).toBeNull();
    expect(w.navCourse).toBeNull();
    // a course for a place that is not there clears too
    setCourse(w, 'nowhere');
    expect(courseGuide(w)).toBeNull();
    expect(w.navCourse).toBeNull();
  });

  it('names the next system after Halden as the Narrows', () => {
    const j = at(3);
    expect(sysById(j.chart, options(j)[0]!.to.id).kind).toBe('gate');
  });

  it('has the Sentinel question her once the link is made: right, it opens the gate itself; wrong, it calls Custody and she forces it', () => {
    for (const wrong of [false, true]) {
      const w = halden();
      // (the order as Ilse's card leaves it: with its signature read, so no card for it opens here)
      w.flags.add('frag_order'); w.flags.add('order_aboard'); w.flags.add('clue_order_sig');
      w.step(STEP, NO);
      const rl = w.gateRelay!;
      const heat = w.bk!.heat;
      const seen: string[] = [];
      for (let i = 0; i < 200 / STEP && !w.flags.has('relay_halden'); i++) {
        const open = w.comms;
        if (open) { seen.push(open.def.id); w.answer(open.def.id.startsWith('board_') ? (wrong ? open.def.choices[0]!.id : RIGHT[open.def.id]!) : open.def.choices[0]!.id); }
        w.ship.x = rl.x + 3; w.ship.z = rl.z; w.ship.vx = w.ship.vz = 0; w.ship.invuln = 99;
        w.step(STEP, NO);
      }
      expect(w.flags.has(boardAsked('halden'))).toBe(true);
      expect(seen.filter((id) => id.startsWith('board_')).slice(0, 2)).toEqual(['board_halden_1', 'board_halden_2']);
      expect(w.flags.has('relay_halden')).toBe(true);
      expect(w.flags.has(wrong ? 'board_halden_1_wrong' : 'board_halden_1_right')).toBe(true);
      expect(w.flags.has(wrong ? 'relay_halden_forced' : 'relay_halden_trusted')).toBe(true);
      if (wrong) expect(w.bk!.heat).toBeGreaterThan(heat); else expect(w.bk!.heat).toBeCloseTo(heat, 5);
    }
  });

  it('has a convinced Sentinel give back what it saw the night the gates locked; a forced one has nothing to say', () => {
    for (const wrong of [false, true]) {
      const w = halden();
      w.flags.add('frag_order'); w.flags.add('order_aboard');
      w.step(STEP, NO);
      const rl = w.gateRelay!;
      for (let i = 0; i < 200 / STEP && !w.flags.has('relay_halden'); i++) {
        const open = w.comms;
        if (open) w.answer(open.def.id.startsWith('board_') ? (wrong ? open.def.choices[0]!.id : RIGHT[open.def.id]!) : open.def.choices[0]!.id);
        w.ship.x = rl.x + 3; w.ship.z = rl.z; w.ship.vx = w.ship.vz = 0; w.ship.invuln = 99;
        w.step(STEP, NO);
      }
      // (content/sentinels.ts VERDICT: its own words as it lets her through, this Sentinel's and no other's)
      const said = () => w.floor.log.some((l) => l.id === 'now_sentinel_trust') || (w.floor as unknown as { q: Array<{ ev: { id?: string } }> }).q.some((l) => l.ev.id === 'now_sentinel_trust');
      for (let i = 0; i < 30 / STEP && !said(); i++) { const o = w.comms ?? w.call; if (o) w.answer(o.def.choices[0]!.id); w.ship.invuln = 99; w.step(STEP, NO); }
      expect(said()).toBe(!wrong);
    }
  }, 30000);

  it('always offers the override as the third answer: taken, the questions stop and she forces the gate', () => {
    const w = halden();
    w.flags.add('frag_order'); w.flags.add('order_aboard');
    w.step(STEP, NO);
    const rl = w.gateRelay!;
    const seen: string[] = [];
    for (let i = 0; i < 200 / STEP && !w.flags.has('relay_halden'); i++) {
      const open = w.comms;
      if (open) {
        seen.push(open.def.id);
        if (open.def.id.startsWith('board_')) expect(open.def.choices.map((c) => c.id)).toContain('force');
        w.answer(open.def.id.startsWith('board_') ? 'force' : open.def.choices[0]!.id);
      }
      w.ship.x = rl.x + 3; w.ship.z = rl.z; w.ship.vx = w.ship.vz = 0; w.ship.invuln = 99;
      w.step(STEP, NO);
    }
    expect(seen.filter((x) => x.startsWith('board_'))).toEqual(['board_halden_1']);
    expect(w.flags.has('relay_halden_forced')).toBe(true);
    expect(w.flags.has('relay_halden')).toBe(true);
  });

  it('plays the Sentinel’s echo of the night once as it wakes, out of reach of the fight, and holds the close until it has played', () => {
    const w = halden();
    w.flags.add('frag_order'); w.flags.add('order_aboard');
    w.step(STEP, NO);
    expect(w.echoNow()).toBeNull();
    const rl = w.gateRelay!;
    for (let i = 0; i < 300 / STEP && !w.echo; i++) {
      const open = w.comms ?? w.call;
      if (open) w.answer(open.def.id.startsWith('board_') ? RIGHT[open.def.id]! : open.def.choices[0]!.id);
      w.ship.x = rl.x + 3; w.ship.z = rl.z; w.ship.vx = w.ship.vz = 0; w.ship.invuln = 99;
      w.step(STEP, NO);
    }
    expect(w.flags.has('relay_halden')).toBe(true);
    const poses = w.echoNow()!;
    expect(poses.length).toBe(4);
    for (const p of poses) expect(Math.hypot(p.x - rl.x, p.z - rl.z)).toBeLessThan(400);
    for (let i = 0; i < 20 / STEP; i++) { const o = w.comms ?? w.call; if (o) w.answer(o.def.choices[0]!.id); w.step(STEP, NO); }
    expect(w.echoNow()).toBeNull();
    expect(w.flags.has('echo_halden')).toBe(true);
    // and it never plays again
    for (let i = 0; i < 2 / STEP; i++) w.step(STEP, NO);
    expect(w.echo).toBeNull();
  });

  it('closes the chapter once the gate is awake, between the systems: her own answers, who stood with her, and what comes next', () => {
    const w = halden();
    w.flags.add('frag_order'); w.flags.add('order_aboard'); w.flags.add('ilse_met');
    w.step(STEP, NO);
    // not before the gate is awake
    for (let i = 0; i < 10 / STEP; i++) w.step(STEP, NO);
    expect(w.chapterPending()).toBeNull();
    const rl = w.gateRelay!;
    let shown = null as ReturnType<World['chapterPending']>;
    for (let i = 0; i < 300 / STEP && !shown; i++) {
      const open = w.comms ?? w.call;
      if (open) w.answer(open.def.id === 'board_halden_2' ? 'ada' : open.def.id.startsWith('board_') ? RIGHT[open.def.id]! : open.def.choices[0]!.id);
      if (!w.flags.has('relay_halden')) { w.ship.x = rl.x + 3; w.ship.z = rl.z; w.ship.vx = w.ship.vz = 0; }
      w.ship.invuln = 99;
      w.step(STEP, NO);
      shown = w.chapterPending();
    }
    expect(shown).not.toBeNull();
    expect(shown!.question).toBe(HUBS.halden!.question);
    expect(shown!.told).toEqual([{ said: 'No. Somebody switched off its warning.', right: true }, { said: 'Ada Aster', right: false }]);
    expect(shown!.stood.map((s) => s.who)).toEqual(['Ilse Marrow']);
    expect(shown!.nextQuestion).toBe(HUBS.m_kessel!.question);
    expect(shown!.stop).toBe('halden');
    w.chapterSeen('halden');
    expect(w.chapterPending()).toBeNull();
  });

  it('says at the close how it went for Brook, whose rescue is the way out of the Reach', () => {
    const def = CHAPTERS.find((c) => c.stop === 'halden')!;
    const brook = (...flags: string[]) => chapterView(def, new Set(['brook_met', ...flags])).stood.map((s) => s.did);
    expect(brook()).toEqual([expect.stringContaining('’ll pay for it')]);
    expect(brook('brook_free')).toEqual([expect.stringContaining('you got him out')]);
    expect(brook('brook_taken')).toEqual([expect.stringContaining('got locked up for it')]);
  });

  it('has Ilse wait at the fuel dock once the order is aboard, once', () => {
    const w = halden();
    w.flags.add('frag_order');
    expect(w.storyGoal().quiet[0]).toBe('Ilse Marrow waits at Kellern Fuel Dock');
    (w as unknown as { phase: string }).phase = 'dock';
    expect(w.berthDue()?.id).toBe('halden_ilse');
    w.berthSeen('halden_ilse');
    expect(w.berthDue()).toBeNull();
    expect(w.flags.has('ada_named')).toBe(true);
  });
});

describe('the hubs are the story (owner, 5 December 2026)', () => {
  it('a saved road journey from before takes them up when it loads', () => {
    const j = newJourney(7, false, 'road');
    expect(hubsOn(j)).toBe(false);
    const back = migrate(JSON.parse(JSON.stringify(j)))!;
    expect(hubsOn(back)).toBe(true);
    // and once more changes nothing
    const lanes = back.chart.routes.length;
    joinHubs(back);
    expect(back.chart.routes.length).toBe(lanes);
  });
});

// a hub's Sentinel remembers what she did in its system's jobs (owner's jobs review, 11 December 2026; content/board.ts SEEN)
describe('what the Sentinel saw', () => {
  /** Halden's hearing: answers by card id (a missing one is the first answer); returns the cards in the order they opened. */
  function hear(flags: string[], pick: (id: string, n: number) => string): { w: World; cards: Array<{ id: string; text: string }> } {
    const w = halden();
    for (const f of ['frag_order', 'order_aboard', 'ilse_met', ...flags]) w.flags.add(f);
    const cards: Array<{ id: string; text: string }> = [];
    const seen = new Map<string, number>();
    for (let i = 0; i < 200 / STEP && !w.flags.has('relay_halden_trusted') && !w.flags.has('relay_halden_forced'); i++) {
      const open = w.comms ?? w.call;
      if (open) {
        const n = (seen.get(open.def.id) ?? 0) + 1; seen.set(open.def.id, n);
        cards.push({ id: open.def.id, text: open.def.text });
        w.answer(open.def.id.startsWith('board_') ? pick(open.def.id, n) : open.def.choices[0]!.id);
      }
      const rl = w.gateRelay;
      if (rl) { w.ship.x = rl.x + 3; w.ship.z = rl.z; w.ship.vx = w.ship.vz = 0; }
      w.ship.invuln = 99;
      w.step(STEP, NO);
    }
    return { w, cards: cards.filter((c) => c.id.startsWith('board_')) };
  }

  it('moves its right answer about, but never puts both of a hub’s first: a mashed key talks no Sentinel round', () => {
    const place = (id: string) => CARD_BY_ID[id]!.choices.findIndex((c) => [c.win.flag ?? []].flat().includes(boardFlag(id, true)));
    const all = BOARDS.flatMap((b) => b.cards.map(place));
    expect(all.every((i) => i === 0 || i === 1)).toBe(true);
    // (it was the second answer every time, 14 of 14, until 25 December 2026)
    expect(all.filter((i) => i === 0).length).toBeGreaterThanOrEqual(5);
    expect(all.filter((i) => i === 1).length).toBeGreaterThanOrEqual(5);
    for (const b of BOARDS) expect(b.cards.some((c) => place(c) > 0), b.stop).toBe(true);
  });

  it('says what it saw before its first question, and asks a wrong answer again once', () => {
    // the second answer wrong the first time, right the second
    const { w, cards } = hear(['job_pirate_toll_won'], (id, n) => (id === 'board_halden_1' ? RIGHT[id]! : n === 1 ? 'ada' : RIGHT[id]!));
    expect(cards.map((c) => c.id)).toEqual(['board_halden_1', 'board_halden_2', 'board_halden_2']);
    expect(cards[0]!.text).toContain('Miners’ Gap');
    expect(cards[2]!.text).toContain('I’ll ask you once more');
    expect(w.flags.has('relay_halden_trusted')).toBe(true);
  });

  it('gives no second chance with nothing seen, nor after two wrong answers', () => {
    const none = hear([], (id) => (id === 'board_halden_1' ? RIGHT[id]! : 'ada'));
    expect(none.cards.map((c) => c.id)).toEqual(['board_halden_1', 'board_halden_2']);
    expect(none.w.flags.has('relay_halden_forced')).toBe(true);
    const both = hear(['job_pirate_toll_won'], (id) => (id === 'board_halden_1' ? 'neglect' : 'ada'));
    expect(both.cards.length).toBe(2);
    expect(both.w.flags.has('relay_halden_forced')).toBe(true);
  });

  it('makes something of her first answer in its own words before it asks the next thing, right or wrong', () => {
    const right = hear([], (id) => RIGHT[id]!), wrong = hear([], (id) => (id === 'board_halden_1' ? 'neglect' : 'ada'));
    expect(right.cards[1]!.text).toMatch(/^“Switched off\? Good heavens\./);
    expect(wrong.cards[1]!.text).toMatch(/^“Yes\. That’s what the letter said\./);
    // each Sentinel has a pair of its own (they all said "That's not what I was told · go on" until 26 December 2026)
    const all = BOARDS.flatMap((b) => CARD_BY_ID[b.cards[0]!]!.choices.flatMap((c) => c.win.follow?.said ?? []));
    expect(all.length).toBe(BOARDS.length * 2);
    expect(new Set(all).size).toBe(all.length);
    for (const l of all) expect(l.split(/\s+/).length, l).toBeLessThanOrEqual(16);
  });

  it('logs a dark answer over a good one, and keeps every line short', () => {
    // (the Drift's walk is the story's own scene: its flag is the scene's, not a job's)
    expect(seenOf('m_kessel', new Set(['drift_walked', 'job_missing_shift_tell', 'job_missing_shift_won']))).toEqual({ dark: true, line: SEEN.m_kessel!.find((r) => r.job === 'missing_shift')!.logged });
    expect(seenOf('m_kessel', new Set(['drift_walked']))!.dark).toBe(false);
    expect(seenOf('m_kessel', new Set())).toBeNull();
    for (const rows of Object.values(SEEN)) for (const r of rows) for (const l of [r.saw, r.logged ?? '']) expect(l.split(/\s+/).length).toBeLessThanOrEqual(16);
  });
});

// the Reach's sign of the Thren (docs/SENTINELS.md): a gutted barge off the line, named once by ADA-1 when she comes near
describe('the gutted barge in the Reach', () => {
  it('lies off the line and is named once', () => {
    const w = halden();
    w.step(STEP, NO);
    const s = w.bk!.sights!.find((x) => x.id === 'hr_barge')!;
    expect(Math.hypot(s.x, s.z)).toBeGreaterThan(400);
    expect(w.flags.has('sight_hr_barge')).toBe(false);
    w.ship.x = s.x + 80; w.ship.z = s.z; w.ship.vx = w.ship.vz = 0;
    for (let i = 0; i < 2 / STEP; i++) { w.ship.invuln = 99; w.step(STEP, NO); }
    expect(w.flags.has('sight_hr_barge')).toBe(true);
  });
});

describe('the folded stops’ jobs', () => {
  it('keeps every old stop’s job in its hub: on arrival, or at a place that has none (fresh review, 18 December 2026)', () => {
    const halden = sortieDef(journeyAtHub(3));
    expect(halden.arrivalJob?.sit).toBe('nothing_to_declare');
    const kessel = sortieDef(journeyAtHub(3, undefined, 'kessel'));
    expect(kessel.situation).toBe('keep_distance');
    expect(kessel.arrivalJob).toBeUndefined();
    // every place of Kessel's has a job, so the Wake's comes once her first job here has ended
    expect(kessel.laterJobs?.map((o) => o.sit)).toEqual(['lifeboat_wake']);
    // the Belt's own stop has a sight (a swarm), so Breakwater's job comes after it
    const belt = sortieDef(journeyAtHub(3, undefined, 'belt'));
    expect(belt.laterJobs?.map((o) => o.sit)).toEqual(['one_filter']);
  });
  it('deals a later job once the job before it has ended, away from the places', () => {
    const def = sortieDef(journeyAtHub(3, undefined, 'kessel'));
    const w = new World(9, { mode: 'breakout', sortie: { ...def, pace: { first: 1e9, calm: 1e9 }, heatRate: 0 }, carry: journeyAtHub(3, undefined, 'kessel').carry });
    expect(w.stage?.def.id).toBe('keep_distance');
    run(w, 1, () => false, false);
    expect(w.stage?.def.id).toBe('keep_distance');
    (w.stage as unknown as { result: string }).result = 'won';
    run(w, 1, () => false, false);
    expect(w.stage?.def.id).toBe('lifeboat_wake');
  });
  it('puts an arrival job she flew past before it rang back in line, not given way', () => {
    const def = sortieDef(journeyAtHub(3));
    const w = new World(9, { mode: 'breakout', sortie: { ...def, pace: { first: 1e9, calm: 1e9 }, heatRate: 0 }, carry: journeyAtHub(3).carry });
    expect(w.stage?.def.id).toBe('nothing_to_declare');
    const gap = w.bk!.areas!.find((a) => a.script === 'branford')!;
    w.ship.x = gap.x; w.ship.z = gap.z;
    run(w, 1, () => false, false);
    expect(w.stage?.def.id).toBe('pirate_toll');
    (w.stage as unknown as { result: string }).result = 'won';
    w.ship.x = 0; w.ship.z = 0;
    run(w, 2, () => false, false);
    expect(w.stage?.def.id).toBe('nothing_to_declare');
  });
  it('plays the giver’s reply on the hub’s own script', () => {
    for (const [id, stop] of [['hr_pike_won_hub', 'halden'], ['mw_anka_hub', 'm_kessel'], ['bb_steward_won_hub', 'b_kessler']]) expect(SCRIPT.find((r) => r.id === id)?.stop, id).toBe(stop);
  });
});

describe('hubs built after a save was made', () => {
  it('lay their lanes when an older hub journey loads, even from a stop they now fold in', async () => {
    const { joinHubs: join, options: opts } = await import('../src/sim/journey');
    const { journeyAtHub: at } = await import('../src/sim/skip');
    const { gateOf: gate } = await import('../src/sim/chart');
    // a hub journey standing at the Scrapgate, saved before the Deep was a hub: its only lane on was to Longwater
    const j = at(5, undefined, 'deep');
    const scrap = gate(j.chart, 2), lantern = j.at;
    j.chart.routes = j.chart.routes.filter((r) => !(r.a === scrap.id && r.b === lantern) && !(r.b === scrap.id && r.a === lantern));
    j.at = scrap.id; j.status = 'chart'; j.dest = null;
    expect(opts(j).map((o) => o.to.id)).not.toContain(lantern);
    join(j);
    expect(opts(j).map((o) => o.to.id)).toContain(lantern);
    // and one saved at Ninth Fold, now folded in, goes on to what comes next
    const fold = j.chart.systems.find((s) => s.name === 'Ninth Fold')!;
    j.at = fold.id;
    join(j);
    expect(opts(j).length).toBeGreaterThan(0);
  });
});
