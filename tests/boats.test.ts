import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import type { InputFrame } from '../src/input/types';
import { BERTHS, berthFlag } from '../src/content/berths';
import { spawnAlien } from '../src/sim/enemies';
import { sortieDef } from '../src/sim/journey';
import { journeyAtHub, type HubPick } from '../src/sim/skip';
import { guideTarget } from '../src/sim/guide';
import { hubBoard } from '../src/sim/hubboard';
import { courseTitle } from '../src/sim/objective';
import { DOCK_MISSED } from '../src/sim/places';
import { World } from '../src/sim/world';

// A big system is about one person, and she meets them at its dock, where she comes in. If she flies on past it, or it is shut to her,
// they come out to her in a boat of their own and the same talk is had alongside (the owner's plan, 1 January 2027: "if you fly past it
// they come out to you"). So nobody has to turn back, and nobody can miss who the system is about.

const NO: InputFrame = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' };

/** The systems that open with a talk at their dock, and whose it is. */
const DOCKS: Array<[HubPick, string, string, string]> = [
  ['halden', 'Halden’s Reach', 'halden_dock', 'Adam Brook'], ['kessel', 'Kessel Hold', 'kessel_oduya', 'Councillor Oduya'],
  ['belt', 'Kessler’s Wreck', 'belt_dov', 'Dov Kessler'], ['deep', 'Lantern Mile', 'deep_ossie', 'Ossie Raine'],
  ['yards', 'Yard Nine', 'yards_anand', 'Ben Anand'], ['hollows', 'Hollowforge', 'forge_voice', 'The Voice'], ['last', 'The Last Toll', 'last_oren', 'Oren Lisle'],
];

/** The system as she flies in, under a quiet sky. */
function arrive(pick: HubPick): World {
  const j = journeyAtHub(7, undefined, pick);
  j.status = 'sortie';
  return new World(11, { mode: 'breakout', sortie: { ...sortieDef(j), pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, blockade: false, place: null, thren: 0, calloway: Infinity }, carry: j.carry });
}

/** The controls held for a place, flat out: what a player does who has seen the gate and nothing else. */
function toward(w: World, x: number, z: number): InputFrame {
  const s = w.ship, want = Math.atan2(-(z - s.z), x - s.x), off = Math.atan2(Math.sin(want - s.heading), Math.cos(want - s.heading));
  return { ...NO, turn: Math.max(-1, Math.min(1, -off * 4)), thrust: Math.abs(off) < 0.6 ? 1 : 0 };
}

/** Fly flat out for the Jump Gate, past everything, until `done`. Seconds it took. */
function past(w: World, secs: number, done: () => boolean): number {
  const from = w.runTime, g = w.bk!.lane;
  for (let i = 0; i < secs / STEP && !done(); i++) {
    const open = w.comms ?? w.call;
    if (open) { w.answer(open.def.choices[0]!.id); continue; }
    w.ship.invuln = 99;
    w.step(STEP, toward(w, g.x, g.z));
  }
  return w.runTime - from;
}
const out = (w: World): string | undefined => w.storyPlace?.def.host;

describe('whoever waits at the dock comes out to her', () => {
  for (const [pick, name, id, who] of DOCKS) {
    const b = BERTHS.find((x) => x.id === id)!;
    it(`${name}: she flies straight past the dock, and ${who} has the same talk alongside`, () => {
      const w = arrive(pick), p = w.bk!.port!;
      // as she comes in, the dock is where she is sent
      w.step(STEP, NO);
      expect(guideTarget(w)).toMatchObject({ kind: 'port', name: p.name });
      // (nobody has said who is at the factory: the line is what she can see)
      const waits = b.waits ? b.waits.replace('{port}', p.name) : `${who} waits at ${p.name}`;
      expect(w.storyGoal().quiet).toContain(waits);

      past(w, 120, () => !!out(w));
      expect(out(w)).toBe(id);
      // a clear miss, not a wide turn in: and nobody is asked to go back for it
      expect(Math.hypot(w.ship.x - p.x, w.ship.z - p.z)).toBeGreaterThan(DOCK_MISSED);
      w.step(STEP, NO);
      // title, marker, board and the quiet line all say the same
      expect(courseTitle(w)?.text).toBe(b.boat!.verb ?? `${who} is coming out to you`);
      expect(guideTarget(w)).toMatchObject({ kind: 'story', name: b.boat!.name });
      expect(hubBoard(w)!.now!.at!.name).toBe(b.boat!.name);
      expect(w.storyGoal().quiet).not.toContain(waits);

      // it catches her up though she never slows down, well before she runs out of system
      expect(past(w, 40, () => w.phase === 'meet')).toBeLessThan(15);
      expect(w.phase).toBe('meet');
      expect(Math.hypot(w.bk!.lane.x - w.ship.x, w.bk!.lane.z - w.ship.z)).toBeGreaterThan(200);
      // the world waits while they talk
      const t = w.runTime;
      for (let i = 0; i < 30; i++) w.step(STEP, NO);
      expect(w.runTime).toBe(t);
      expect([w.berthDue()?.id, w.berthBoat]).toEqual([id, b.boat!.name]);

      w.berthSeen(id);
      expect(w.phase).toBe('play');
      for (const f of [berthFlag(id), `restocked_${b.stop}`, ...(b.sets ?? [])]) expect(w.flags.has(f), f).toBe(true);
      if (b.gift) expect(w.levels[b.gift]).toBeGreaterThan(0);
      w.step(STEP, { ...NO });
      // on with the next thing, and the dock is a dock like any other
      expect(out(w)).toBeUndefined();
      expect(w.hubNeed?.at).not.toBe('port');
      expect(w.storyGoal().quiet).not.toContain(waits);
      past(w, 10, () => false);
      expect(w.phase).toBe('play');
      expect(out(w)).toBeUndefined();
    }, 30_000);
  }

  it('stays put while she is still on her way in, and while there is a fight on', () => {
    const w = arrive('halden'), p = w.bk!.port!;
    past(w, 60, () => w.ship.z < p.z - DOCK_MISSED * 0.8);
    expect(out(w)).toBeUndefined();
    // a fight comes first: nobody flies out into it, and they set out once it is over
    const foe = spawnAlien('scout', w.ship, 0, w.rng);
    foe.hp = foe.maxHp = 1e9;
    w.aliens.push(foe);
    const fight = (secs: number) => { for (let i = 0; i < secs / STEP; i++) { foe.x = w.ship.x + 30; foe.z = w.ship.z; past(w, STEP, () => false); } expect(w.inDanger()).toBe(true); };
    const over = () => { w.aliens.splice(w.aliens.indexOf(foe), 1); w.shots.length = 0; };
    fight(6);
    expect(w.ship.z).toBeLessThan(p.z - DOCK_MISSED);
    expect(out(w)).toBeUndefined();
    over();
    past(w, 5, () => !!out(w));
    expect(out(w)).toBe('halden_dock');
    // one that starts as they come alongside holds the talk up as well, as it would the dock
    w.aliens.push(foe);
    fight(15);
    expect(w.phase).toBe('play');
    over();
    past(w, 10, () => w.phase === 'meet');
    expect(w.phase).toBe('meet');
  });

  // The Voice's drone came up in the middle of Noor's readings, for the longest talk in the system (the pacing pilot's long way round, 2 January 2027)
  it('waits for a job to be over, as it does for a fight', () => {
    const w = arrive('hollows'), at = w.bk!.areas!.find((a) => a.script === 'h_gaunt')!, off = Math.sign(at.z - w.bk!.port!.z);
    // (at Noor's, heading back toward the dock or on away from it: on her way back nobody need come out to her)
    const stay = (secs: number, back: boolean, done: () => boolean) => {
      for (let i = 0; i < secs / STEP && !done(); i++) {
        w.ship.x = at.x + 60; w.ship.z = at.z + 60; w.ship.vx = 0; w.ship.vz = back ? -off : off; w.ship.invuln = 99;
        const open = w.comms ?? w.call;
        if (open) { w.answer(open.choices.find((x) => x.ok)!.id); continue; }
        w.step(STEP, NO);
      }
    };
    stay(40, true, () => !!w.stage?.taken);
    expect([w.stage!.def.id, w.stage!.taken, out(w)]).toEqual(['ring_centre', true, undefined]);
    stay(20, false, () => w.phase === 'meet');
    expect([w.phase, w.stage!.result]).toEqual(['play', null]);
    (w.stage as unknown as { finish(x: World, r: string): void }).finish(w, 'won');
    stay(30, false, () => w.phase === 'meet');
    expect([w.phase, w.berthDue()?.id]).toEqual(['meet', 'forge_voice']);
  });

  it('comes out too when the dock is shut to her', () => {
    const w = arrive('halden');
    for (let i = 0; i < 12 / STEP; i++) { w.ship.invuln = 99; w.step(STEP, NO); }
    expect(out(w)).toBeUndefined();
    w.portShut = true;
    for (let i = 0; i < 1 / STEP; i++) { w.ship.invuln = 99; w.step(STEP, NO); }
    expect(out(w)).toBe('halden_dock');
  });

  it('has the talk at the dock if she turns back and docks after all', () => {
    const w = arrive('belt'), p = w.bk!.port!;
    past(w, 120, () => !!out(w));
    // (round behind her, and she is at the clamps before he is)
    const back = (w as unknown as { mover: { x: number; z: number } });
    for (let i = 0; i < 6 / STEP && w.phase === 'play'; i++) {
      w.ship.invuln = 99; w.ship.x = p.x; w.ship.z = p.z; w.ship.vx = w.ship.vz = 0;
      if (back.mover) { back.mover.x = p.x; back.mover.z = p.z - 300; }
      w.step(STEP, NO);
    }
    expect(w.phase).toBe('dock');
    expect([w.berthDue()?.id, w.berthBoat]).toEqual(['belt_dov', '']);
    w.berthSeen('belt_dov');
    for (let i = 0; i < 5 / STEP; i++) { w.ship.invuln = 99; w.step(STEP, NO); }
    expect(out(w)).toBeUndefined();
  });
});
