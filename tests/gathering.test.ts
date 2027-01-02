import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { FRIENDS, FRIEND_FLAGS, SPEAKERS, whoCame } from '../src/content/friends';
import { SCRIPT } from '../src/content/script';
import type { Alien } from '../src/sim/enemies';
import { relayOf } from '../src/sim/breakout';
import { FRIENDS_HOLD } from '../src/sim/gathering';
import { storyTarget } from '../src/sim/guide';
import { sortieDef } from '../src/sim/journey';
import { shownTitle } from '../src/sim/objective';
import { scriptKey } from '../src/sim/road';
import { siteTags } from '../src/sim/sitetags';
import { journeyAtHub } from '../src/sim/skip';
import { World } from '../src/sim/world';

// The last gate (content/script/threshold.ts, sim/gathering.ts; the calmer story, 1 January 2027): who comes, no more than four of them
// speaking, and then Calloway, the First Sentinel's question, the roll of every Sentinel she woke, and the gate.

const NO = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' } as const;
/** As anyone gets here: Sam taken, Calloway met, every Sentinel on the way awake, Doris's secret told. */
const ROAD = ['first', 'halden', 'narrows', 'm_kessel', 'rift', 'b_kessler', 'scrapgate', 'd_lantern', 'slowdoor', 'y_nine', 'breaker', 'tollgate', 'h_forge', 'seam', 'l_toll'].map((r) => `relay_${r}`);
/** The flags behind each friend, as their favour or job leaves it. */
const HELPED = ['friend_drift', 'job_pirate_toll_won', 'friend_ossie', 'job_long_walk_won', 'friend_anand', 'job_cradle_crew_won', 'friend_ilse', 'friend_dov', 'friend_kestrel'];

function wane(flags: string[], drop: string[] = []): World {
  const j = journeyAtHub(7, undefined, 'last');
  const has = new Set([...j.carry.flags].filter((f) => !FRIEND_FLAGS.includes(f) && !HELPED.includes(f) && f !== 'drift_walked'));
  for (const f of [...ROAD, 'sam_taken', 'calloway_tolled', 'warden_note_4', ...flags]) has.add(f);
  for (const f of drop) has.delete(f);
  j.carry.flags = [...has];
  const s = j.chart.systems.find((x) => scriptKey(j.chart, x) === 'l_wane')!;
  j.trail.push(s.id); j.at = s.id; j.status = 'sortie'; j.dest = j.chart.edge;
  return new World(5, { mode: 'breakout', sortie: sortieDef(j), carry: j.carry });
}

interface Flight {
  w: World;
  /** What was said and shown, in order: radio and card ids, notice headlines. */
  log: string[];
  /** The goal on screen and what it points at, each time either changes. */
  goals: string[];
  /** The nearest any friend came to her, and how near the gate any of them was before Calloway was out of it. */
  near: number;
  early: number;
  /** Where each friend's ship was, from her, when it came in. */
  behind: number[];
  /** Seconds from Calloway's answer to the gate, and the roll's own. */
  took: number;
  out: boolean;
}

/** Flies to whatever the marker points at, as a player would, and answers Calloway with `answer`; the fight is taken as won after `fight` s. */
function fly(w: World, answer: string, { speed = 30, fight = 12, secs = 240 } = {}): Flight {
  const g = w.bk!.lane, f: Flight = { w, log: [], goals: [], near: Infinity, early: Infinity, behind: [], took: 0, out: false };
  const seen = new Set<Alien>(), L = Math.hypot(g.x - w.ship.x, g.z - w.ship.z), ux = (g.x - w.ship.x) / L, uz = (g.z - w.ship.z) / L;
  let logged = 0, answered = 0;
  for (let i = 0; i < secs / STEP; i++) {
    w.ship.invuln = 99;
    const to = storyTarget(w) ?? g, d = Math.hypot(to.x - w.ship.x, to.z - w.ship.z) || 1, v = Math.min(speed, d);
    w.ship.vx = (to.x - w.ship.x) / d * v; w.ship.vz = (to.z - w.ship.z) / d * v;
    w.ship.heading = Math.atan2(-(to.z - w.ship.z), to.x - w.ship.x);
    const open = w.comms ?? w.call;
    if (open) { expect(open.def.id).toBe('calloway_last'); expect(w.answer(answer)).toBe(true); answered = w.runTime; }
    const b = w.command.boss;
    if (b && b.fightT > fight && !b.leaving) { b.hp = 1; (w as unknown as { hurtBoss(n: number, s: string, x: number, y: number, z: number): void }).hurtBoss(9, 'laser', b.x, 0, b.z); }
    w.step(STEP, NO);
    w.events.length = 0;
    for (; logged < w.floor.log.length; logged++) { const l = w.floor.log[logged]!; if (l.kind !== 'close') f.log.push(l.id.replace(/^(story|cue)_/, '')); }
    const goal = `${shownTitle(w)} > ${storyTarget(w)?.kind}`;
    if (goal !== f.goals.at(-1)) f.goals.push(goal);
    for (const a of w.gathering!.hulls) {
      if (!seen.has(a)) { seen.add(a); f.behind.push((a.x - w.ship.x) * ux + (a.z - w.ship.z) * uz); }
      f.near = Math.min(f.near, Math.hypot(a.x - w.ship.x, a.y, a.z - w.ship.z) - a.r);
      if (!w.callowaySettled) f.early = Math.min(f.early, Math.hypot(a.x - g.x, a.z - g.z));
    }
    if (w.phase === 'over' || w.run.escaped) { f.out = true; break; }
  }
  f.took = w.runTime - answered;
  return f;
}
const at = (f: Flight, id: string) => f.log.indexOf(id);
const inOrder = (f: Flight, ids: string[]) => { expect(f.log).toEqual(expect.arrayContaining(ids)); expect([...ids].sort((a, b) => at(f, a) - at(f, b))).toEqual(ids); };
/** What follows Calloway, whichever way it goes. */
const ENDS = ['first_sentinel', 'winnie', 'first_opens', 'th_doris', 'Ada’s key works'];

describe('who comes to the last gate', () => {
  it('is one friend for each favour or job, each with a line of their own, and no more than four of them speak', () => {
    for (const f of FRIENDS) {
      const r = SCRIPT.find((x) => x.id === f.row)!;
      expect(r.stop, f.row).toBe('l_wane');
      expect('radio' in r.do && r.do.radio.text, f.row).toBe(f.line);
      expect(r.if?.has, f.row).toEqual([f.flag]);
    }
    // whoever is here, the lines are the first four's: each waits on there being fewer than four before it
    for (const came of [FRIENDS.slice(0), FRIENDS.slice(3), FRIENDS.filter((_, i) => i % 2), FRIENDS.slice(-2), []]) {
      const has = new Set(came.map((f) => f.flag));
      const says = FRIENDS.filter((f) => { const c = SCRIPT.find((x) => x.id === f.row)!.if!; return has.has(f.flag) && c.few!.of.filter((x) => has.has(x)).length < c.few!.under; });
      expect(says).toEqual(whoCame(has).slice(0, SPEAKERS));
    }
  });

  it('all nine fly in from behind her, keep clear of her, and hold short of the gate until Calloway is out of it', () => {
    const f = fly(wane(HELPED), 'fight'), g = f.w.gathering!;
    expect(whoCame(f.w.flags)).toHaveLength(9);
    expect([...g.rows].sort()).toEqual(FRIENDS.map((x) => x.row).sort());
    expect(g.hulls).toHaveLength(FRIENDS.reduce((n, x) => n + x.ships.length, 0));
    for (const b of f.behind) expect(b).toBeLessThan(-80);
    expect(f.near).toBeGreaterThan(12);
    expect(f.early).toBeGreaterThan(FRIENDS_HOLD - 30);
    // the first four of them, each once, and then no more
    expect(f.log.filter((id) => FRIENDS.some((x) => x.row === id))).toEqual(FRIENDS.slice(0, SPEAKERS).map((x) => x.row));
    // by the time it opens they are round it, with the way in left clear
    const lane = f.w.bk!.lane, mast = relayOf(f.w.bk!)!;
    for (const a of g.hulls) {
      const d = Math.hypot(a.x - lane.x, a.z - lane.z);
      expect(d, a.ward?.tag).toBeGreaterThan(90);
      expect(d, a.ward?.tag).toBeLessThan(190);
      expect(Math.hypot(a.x - mast.x, a.z - mast.z), a.ward?.tag).toBeGreaterThan(45);
    }
    expect(f.out).toBe(true);
  });

  it('is heard even by somebody flying flat out, two of them at least', () => {
    const f = fly(wane(HELPED), 'fight', { speed: 39 });
    const before = f.log.slice(0, at(f, 'calloway_last')).filter((id) => FRIENDS.some((x) => x.row === id));
    expect(before.length).toBeGreaterThanOrEqual(2);
    // ...and nobody says hello over the fight
    expect(f.log.slice(at(f, 'calloway_last')).some((id) => FRIENDS.some((x) => x.row === id))).toBe(false);
  });

  it('is nobody, for somebody who helped nobody, and the gate still opens for her', () => {
    const f = fly(wane([]), 'fight');
    expect(f.w.gathering!.hulls).toHaveLength(0);
    expect(f.log).toContain('Nobody came');
    expect(f.log).not.toContain('You’re not alone');
    expect(f.out).toBe(true);
  });

  it('has their names over their ships as they come in, the last two at most, and Calloway’s over hers from the start', () => {
    const w = wane(HELPED), tags = FRIENDS.map((f) => f.tag), seen = new Set<string>(), g = w.bk!.lane, L = Math.hypot(g.x - w.ship.x, g.z - w.ship.z);
    for (let i = 0; i < 70 / STEP && !w.comms; i++) {
      w.ship.invuln = 99; w.ship.vx = (g.x - w.ship.x) / L * 12; w.ship.vz = (g.z - w.ship.z) / L * 12;
      w.step(STEP, NO); w.events.length = 0;
      if (i % 30) continue;
      const over = siteTags(w).filter((t) => tags.includes(t.name));
      expect(over.length).toBeLessThanOrEqual(2);
      // (a name sits on a ship of theirs, and is a name alone)
      for (const o of over) { seen.add(o.name); expect(o.line).toBe(''); expect(w.gathering!.hulls.some((a) => a.ward?.tag === o.name && a.x === o.x && a.z === o.z)).toBe(true); }
    }
    expect([...seen].sort()).toEqual([...tags].sort());
    w.ship.x = g.x * 0.5; w.ship.z = g.z * 0.5;
    const near = (d: number) => { const p = w.patience!; w.ship.x = p.x - (g.x / L) * d; w.ship.z = p.z - (g.z / L) * d; return siteTags(w).find((t) => t.name === 'The Patience'); };
    expect(near(400)?.line).toBe('across the last gate');
    expect(near(600)).toBeUndefined();
  });

  it('cannot be hurt by a stray shot', () => {
    const w = wane(HELPED);
    for (let i = 0; i < 20 / STEP; i++) { w.ship.invuln = 99; w.step(STEP, NO); }
    const a = w.gathering!.hulls[0]!, hp = a.hp;
    expect(w.hurtAlien(a, 500, 'laser', a.x, a.y, a.z)).toBe(false);
    expect([a.hp, w.aliens.includes(a)]).toEqual([hp, true]);
  });
});

describe('the last gate, in order', () => {
  it('beaten: Sam first, then the question, its answer, the roll, Doris, and it opens', () => {
    const f = fly(wane(HELPED), 'fight');
    inOrder(f, ['You’re not alone', 'th_walk', 'calloway_last', 'th_sam_free', ...ENDS]);
    expect(f.goals).toEqual([
      'Fly to the last gate > lane', 'Beat the Patience > lane', 'Reactivate the Sentinel > relay', 'Reactivating the Sentinel > relay', 'Fly through the last gate > lane', 'Jump > lane',
    ]);
    // nothing else has a word: no raiders, no swarm, no second roll call, and ADA-1 leaves it to them
    expect(f.log.slice(at(f, 'calloway_last'))).toEqual(['calloway_last', 'th_sam_free', ...ENDS]);
  });

  it('talked round: she stands aside, and it is the same', () => {
    const f = fly(wane([...HELPED, 'calloway_turned']), 'stand');
    inOrder(f, ['calloway_last', 'th_sam_free', ...ENDS]);
    // her ship is still there to see, well clear of the way in
    const p = f.w.patience!, g = f.w.bk!.lane;
    expect(p.label).toContain('standing aside');
    expect(Math.hypot(p.x - g.x, p.z - g.z)).toBeGreaterThan(120);
    // from her last word to the gate: a minute and a half at the most
    expect(f.took).toBeLessThan(95);
  });

  it('run for: the Sentinel is woken under her guns, and Sam stays aboard', () => {
    const f = fly(wane(HELPED), 'run', { fight: Infinity });
    inOrder(f, ['calloway_last', ...ENDS]);
    expect(f.log).not.toContain('th_sam_free');
    expect(f.goals).not.toContain('Beat the Patience > lane');
    expect(f.out).toBe(true);
  });

  it('keeps the First Sentinel for after Calloway, however long she sits beside it', () => {
    const w = wane(HELPED), m = relayOf(w.bk!)!;
    for (let i = 0; i < 70 / STEP; i++) { w.ship.invuln = 99; w.ship.x = m.x - 15; w.ship.z = m.z; w.ship.vx = w.ship.vz = 0; w.step(STEP, NO); if (w.comms) break; }
    expect(w.uplink).toBe(0);
    expect(w.gateWhy).toBe('Calloway’s in the way');
    expect(w.comms?.def.id).toBe('calloway_last');
  });

  it('lights the gate a lamp at a time as the names are called, all of them by the time it opens', () => {
    const w = wane([...HELPED, 'calloway_turned']), g = w.bk!.lane, lamps: number[] = [];
    let shut = true, dark = 0;
    for (let i = 0; i < 200 / STEP && shut; i++) {
      w.ship.invuln = 99;
      const to = storyTarget(w) ?? g, d = Math.hypot(to.x - w.ship.x, to.z - w.ship.z) || 1, v = Math.min(39, d);
      w.ship.vx = (to.x - w.ship.x) / d * v; w.ship.vz = (to.z - w.ship.z) / d * v;
      if (w.comms) w.answer('stand');
      w.step(STEP, NO); w.events.length = 0;
      const lit = Math.floor(w.gathering!.rolled(w) * 16);
      if (w.uplink < 1) { dark = Math.max(dark, lit); continue; }
      if (lit !== lamps.at(-1)) lamps.push(lit);
      shut = w.gateWhy !== '';
    }
    expect(dark).toBe(0);
    expect(lamps).toEqual(Array.from({ length: 17 }, (_, i) => i));
    expect(shut).toBe(false);
  });

  it('has nothing else going on: no storm, no well, nobody else’s trouble', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const j = journeyAtHub(seed, undefined, 'last'), s = j.chart.systems.find((x) => scriptKey(j.chart, x) === 'l_wane')!;
      j.trail.push(s.id); j.at = s.id; j.status = 'sortie'; j.dest = j.chart.edge;
      const def = sortieDef(j);
      expect([def.twist, def.place, def.situation], `journey ${seed}`).toEqual(['threshold', null, null]);
    }
  });

  it('picks up where it was if the game is closed, or she is wrecked', () => {
    /** The same system again, with what she has answered and heard so far, as the save keeps it (sim/journey.ts bankAnswer). */
    const again = (w: World): World => {
      const c = w.carry(), j = journeyAtHub(7, undefined, 'last'), s = j.chart.systems.find((x) => scriptKey(j.chart, x) === 'l_wane')!;
      j.trail.push(s.id); j.at = s.id; j.status = 'sortie'; j.dest = j.chart.edge;
      j.carry = { ...j.carry, flags: [...c.flags], seen: [...c.seen] };
      return new World(6, { mode: 'breakout', sortie: sortieDef(j), carry: j.carry });
    };
    const until = (w: World, done: () => boolean, answer: string | null): void => {
      const g = w.bk!.lane;
      for (let i = 0; i < 200 / STEP && !done(); i++) {
        w.ship.invuln = 99;
        const to = storyTarget(w) ?? g, d = Math.hypot(to.x - w.ship.x, to.z - w.ship.z) || 1, v = Math.min(39, d);
        w.ship.vx = (to.x - w.ship.x) / d * v; w.ship.vz = (to.z - w.ship.z) / d * v;
        if (w.comms && answer) w.answer(answer);
        w.step(STEP, NO); w.events.length = 0;
      }
      expect(done()).toBe(true);
    };
    // broken off in the fight: she flies in again with the same goal and the same friends, who have said their piece, and Calloway is there
    const first = wane(HELPED);
    until(first, () => !!first.command.boss, 'fight');
    const f = fly(again(first), 'fight');
    expect(f.goals[0]).toBe('Fly to the last gate > lane');
    expect(f.w.gathering!.hulls).toHaveLength(14);
    const spoke = first.floor.log.map((l) => l.id.replace('story_', '')).filter((id) => FRIENDS.some((x) => x.row === id));
    expect(spoke.length).toBeGreaterThanOrEqual(2);
    for (const id of ['You’re not alone', ...spoke]) expect(f.log, id).not.toContain(id);
    inOrder(f, ['calloway_last', 'th_sam_free', ...ENDS]);
    // broken off once she is out of it: she stays out of it, and the First Sentinel is next
    const turned = wane([...HELPED, 'calloway_turned']);
    until(turned, () => turned.lastGateClear, 'stand');
    const g = fly(again(turned), 'stand');
    expect(g.w.patience).toBeNull();
    expect(g.goals[0]).toBe('Reactivate the Sentinel > relay');
    expect(g.log).not.toContain('calloway_last');
    inOrder(g, ENDS);
    expect([f.out, g.out]).toEqual([true, true]);
  });

  it('opens with the radio switched off, and with Winnie asleep', () => {
    const quiet = wane(HELPED);
    quiet.floor.mute = true;
    expect(fly(quiet, 'fight').out).toBe(true);
    const alone = fly(wane(HELPED, ['relay_narrows']), 'fight');
    expect(alone.log).not.toContain('winnie');
    inOrder(alone, ['first_sentinel', 'first_opens', 'Ada’s key works']);
  });
});
