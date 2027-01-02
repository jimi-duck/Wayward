import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { HUBS } from '../src/content/hubs';
import { ADAS_MEMORIES, memoryAt, memoryFlag, memoryOfCard, memoryView, pageOf, wholeOf } from '../src/content/memories';
import { GATES } from '../src/content/road';
import { SCRIPT } from '../src/content/script';
import { SENTINEL_NAME } from '../src/content/sentinels';
import { WALL_BY_FLAG } from '../src/content/wall';
import { sortieDef } from '../src/sim/journey';
import { scriptKey } from '../src/sim/road';
import { journeyAtHub, type HubPick } from '../src/sim/skip';
import { storySoFar } from '../src/sim/sofar';
import { World } from '../src/sim/world';

// Ada's memories (content/memories.ts, the calmer story, 1 January 2027): one at each small system, read on the page as she leaves and never
// in a fight; her whole note is in the evidence file.

const NO = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' } as const;
const words = (s: string): number => s.replace(/[“”·]/g, ' ').trim().split(/\s+/).filter(Boolean).length;

/** A small system with nobody in it, reached from the hub before it. */
function small(pick: HubPick, script: string, ...flags: string[]): World {
  const j = journeyAtHub(7, undefined, pick);
  j.status = 'sortie';
  j.at = j.chart.systems.find((s) => scriptKey(j.chart, s) === script)!.id;
  j.carry.flags.push(...flags);
  return new World(11, { mode: 'breakout', sortie: { ...sortieDef(j), pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, blockade: false, place: null, thren: 0, calloway: Infinity }, carry: j.carry });
}

describe('Ada’s memories', () => {
  it('are one to each small system, in the order of the road, each kept by that gate’s own Sentinel', () => {
    expect(ADAS_MEMORIES.map((m) => m.stop)).toEqual(GATES.map((g) => g.script).filter((s) => s !== 'threshold'));
    expect(ADAS_MEMORIES.map((m) => m.n)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    for (const m of ADAS_MEMORIES) expect(m.kept, m.stop).toContain(SENTINEL_NAME[m.stop]!);
  });

  it('are short enough to read at a glance, and whole in the file', () => {
    for (const m of ADAS_MEMORIES) {
      const page = pageOf(m), all = wholeOf(m);
      expect(page.length, m.title).toBeLessThanOrEqual(5);
      expect(page.reduce((n, l) => n + words(l), 0), m.title).toBeLessThanOrEqual(80);
      for (const l of page) expect(words(l), l).toBeLessThanOrEqual(34);
      for (const l of page) expect(all).toContain(l);
      expect(all.reduce((n, l) => n + words(l), 0), m.title).toBeLessThanOrEqual(130);
    }
  });

  it('each have a picture, a place in the evidence file, and where the road goes next', () => {
    for (const m of ADAS_MEMORIES) {
      expect(existsSync(`src/art/memories/${m.n}.webp`), `${m.n}`).toBe(true);
      expect(WALL_BY_FLAG[m.wall], m.wall).toBeDefined();
      const v = memoryView(m);
      expect(v.next, m.title).toBeTruthy();
      expect(v.nextQuestion, m.title).toMatch(/\?$/);
      if (m.next.hub) expect(HUBS[m.next.hub], m.next.hub).toBeDefined();
    }
  });

  it('open in flight at the Seam only, where Sam rings after it', () => {
    const cards = SCRIPT.flatMap((r) => ('card' in r.do && memoryOfCard(r.do.card) ? [`${r.stop} ${r.do.card}`] : []));
    expect([...new Set(cards)]).toEqual(['seam warden_note_7']);
  });

  it('are on the page as she leaves, once the Sentinel is awake, and only once', () => {
    const w = small('kessel', 'rift');
    expect(w.pagePending()).toBeNull();
    w.flags.add('relay_rift');
    const page = w.pagePending()!;
    expect(page).toMatchObject({ kind: 'memory', n: 2, stop: 'rift', title: 'Twenty-three names' });
    w.pageSeen(page);
    // the story's flag, and its row in the evidence file
    expect(w.flags.has(memoryFlag(2))).toBe(true);
    expect(w.flags.has('rec_turnaway')).toBe(true);
    expect(w.pagePending()).toBeNull();
  });

  it('are not shown again to a journey that read them as letters', () => {
    const w = small('kessel', 'rift', 'relay_rift', 'warden_note_2');
    expect(w.pagePending()).toBeNull();
  });

  it('never stop her in flight, however long she stays once the Sentinel is awake', () => {
    const w = small('kessel', 'rift', 'ashgrove_met'), g = w.bk!.lane;
    w.flags.add('relay_rift');
    for (let i = 0; i < 60 / STEP; i++) {
      w.ship.x = g.x * 0.5; w.ship.z = g.z * 0.5; w.ship.vx = w.ship.vz = 0; w.ship.invuln = 99;
      w.step(STEP, NO);
      w.events.length = 0;
      expect(w.comms && memoryOfCard(w.comms.def.id)).toBeFalsy();
    }
  }, 30000);

  it('are listed on Story so far once read, and what Ada did is kept back until she has said it', () => {
    const at = (flags: string[]) => storySoFar(['core_met', ...flags], (s) => s, 2);
    expect(at([]).memories).toEqual([]);
    expect(at([]).world.join(' ')).not.toMatch(/Ada[^.]*(helped|sorry)/);
    const one = at([memoryFlag(1)]);
    expect(one.memories.map((m) => m.n)).toEqual([1]);
    expect(one.world.join(' ')).toMatch(/Ada, helped to do it/);
    expect(memoryAt('halden')).toBeUndefined();
  });
});
