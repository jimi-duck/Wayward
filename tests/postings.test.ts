import { existsSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { InputFrame } from '../src/input/types';
import { STEP } from '../src/core/loop';
import { ROAD_POSTINGS, EXPANSE_POSTINGS, ON_BOARD, postingArt, type Posting } from '../src/content/postings';
import { FAVOURS } from '../src/content/favours';
import { FEATURES } from '../src/content/features';
import { HUBS } from '../src/content/hubs';
import { MISSIONS } from '../src/content/missions';
import { LEGS } from '../src/content/road';
import { SITUATIONS, type SituationDef } from '../src/content/situations';
import { CULL, type Alien } from '../src/sim/enemies';
import { startExpanse } from '../src/sim/expanse';
import { guideTarget } from '../src/sim/guide';
import { newJourney, sortieDef } from '../src/sim/journey';
import { navPlaces, setCourse } from '../src/sim/nav';
import { POST_COURSE, sectorJobs, type Post } from '../src/sim/postings';
import { HUB_PICKS, journeyAtHub, type HubPick } from '../src/sim/skip';
import { Stage } from '../src/sim/stage';
import type { GameEvent } from '../src/sim/events';
import { World } from '../src/sim/world';
import { boardLine } from '../src/ui/jobboard';

// Job postings (the owner, 2 January 2027: "add them into the supply hubs under something like job postings"): the eleven jobs the calmer
// story took off the road are notes on a board at the dock (content/postings.ts, sim/postings.ts, docs/MISSIONS.md). How each one plays is
// flown by the pilot (docs/BALANCE-POSTINGS.md); these hold the board's rules.

const NO: InputFrame = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' };
const PICK: Record<string, HubPick> = { halden: 'halden', m_kessel: 'kessel', b_kessler: 'belt', d_lantern: 'deep', y_nine: 'yards' };
const ALL: Posting[] = [...Object.values(ROAD_POSTINGS).flat(), ...EXPANSE_POSTINGS];
const words = (s: string): number => s.replace(/[“”"·]/g, ' ').trim().split(/\s+/).filter(Boolean).length;

/** A big system with its board, quiet: nobody hunts her, and nothing else comes. */
function road(stop: string, seed = 7, flags: string[] = []): World {
  const j = journeyAtHub(seed, undefined, PICK[stop] ?? (stop as HubPick));
  j.carry.flags.push(...flags);
  return new World(11, { mode: 'breakout', sortie: { ...sortieDef(j), pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, blockade: false, place: null, thren: 0, calloway: Infinity }, carry: j.carry, space: true });
}
/** A sector of the Expanse. */
function sector(n: number, seed = 7): World {
  const j = newJourney(seed, false, 'road', undefined, true);
  startExpanse(j);
  j.expanse!.sector = n;
  return new World(3, { mode: 'breakout', sortie: sortieDef(j), carry: j.carry, space: true });
}
/** Docked at the board of one of them. */
function dockAt(w: World, name: string): void {
  const b = w.bk!;
  b.port = (b.hubs ?? [b.port!]).find((h) => h.name === name)!;
  w.ship.x = b.port.x; w.ship.z = b.port.z; w.ship.vx = w.ship.vz = 0;
  w.docked = true; w.phase = 'dock';
}
function off(w: World): void { w.undock(); w.ship.invuln = 99; }
function run(w: World, secs: number, each?: (e: GameEvent[]) => boolean | void): void {
  for (let i = 0; i < secs / STEP; i++) { w.ship.invuln = 99; w.step(STEP, NO); const stop = each?.(w.events); w.events.length = 0; if (stop) return; }
}
function put(w: World, p: { x: number; z: number }, dx = 0, dz = 0): void { w.ship.x = p.x + dx; w.ship.z = p.z + dz; w.ship.vx = w.ship.vz = 0; w.prev.x = w.ship.x; w.prev.z = w.ship.z; }
const noteOf = (w: World, id: string): Post => w.jobBoard.posts.find((p) => p.def.id === id)!;
/** Took a job at its dock, and is at the place. */
function at(w: World, id: string): Post {
  const p = noteOf(w, id);
  dockAt(w, p.dock);
  for (const q of w.jobBoard.posts) if (q !== p && q.dock === p.dock) w.flags.add(`posted_${q.key}_${q.def.id}`);
  expect(w.jobBoard.take(w, id), id).toBe(true);
  off(w);
  run(w, 0.5);
  put(w, p, -p.ux * 20, -p.uz * 20);
  run(w, 1);
  return p;
}

describe('the notes', () => {
  it('has all eleven jobs the story left behind, and nothing else', () => {
    const left = ['needle', 'one_filter', 'heavy_tanker', 'keep_distance', 'ransom_crew', 'drift_cache', 'tarik_bend', 'missing_payroll', 'kill_zone', 'lose_prefect', 'dead_drop'];
    expect(Object.values(ROAD_POSTINGS).flat().map((p) => p.id).sort()).toEqual([...left].sort());
    expect(EXPANSE_POSTINGS.map((p) => p.id).sort()).toEqual([...left].sort());
    // none of them is dealt to the road as well: one that rang there and hung on the board would be there twice
    const dealt = new Set(LEGS.flat().flatMap((s) => [s.job, s.scene]).filter(Boolean));
    for (const id of left) expect(dealt.has(id), id).toBe(false);
  });

  it('hangs them at the dock of a big system, two at a time at most to start with, and never rings', () => {
    for (const [stop, notes] of Object.entries(ROAD_POSTINGS)) {
      expect(HUBS[stop]?.stop, stop).toBe(stop);
      expect(notes.length, stop).toBeGreaterThanOrEqual(ON_BOARD);
    }
    for (const p of ALL) {
      const d = p.scene as SituationDef;
      expect([d.card, d.accept, d.also, d.after, d.ignore, d.trap], p.id).toEqual([undefined, undefined, undefined, undefined, undefined, undefined]);
      expect([d.weight, d.hail], p.id).toEqual([0, -1]);
    }
  });

  it('pays for doing it and takes nothing for trying', () => {
    for (const p of ALL) {
      expect(p.scene.win!.chits, p.id).toBeGreaterThan(0);
      expect(Object.keys(p.scene.lose!), p.id).toEqual(['text']);
      // a good word from somebody is never a bad one from somebody else: that was the price of a job she had been rung up for
      for (const v of Object.values(p.scene.win!.standing ?? {})) expect(v, p.id).toBeGreaterThan(0);
    }
  });

  it('keeps every note short enough to read standing up, with a picture', () => {
    for (const p of ALL) {
      const m = MISSIONS.find((x) => x.id === p.id)!;
      expect(m, p.id).toBeTruthy();
      expect(words(p.note), `${p.id}: ${p.note}`).toBeLessThanOrEqual(40);
      expect(words(p.scene.name), p.id).toBeLessThanOrEqual(4);
      expect(words(p.who), p.id).toBeLessThanOrEqual(8);
      for (const line of [p.scene.goal.line, p.scene.goal.then ?? '', p.scene.win!.text, p.scene.lose!.text, p.scene.goal.late ?? '']) expect(words(line), `${p.id}: ${line}`).toBeLessThanOrEqual(12);
      for (const s of p.scene.say!) expect(words(s.text), `${p.id}: ${s.text}`).toBeLessThanOrEqual(32);
      if (p.scene.threat?.say) expect(words(p.scene.threat.say), p.id).toBeLessThanOrEqual(32);
      expect(existsSync(`src/art/jobs/${postingArt(p.id)}.webp`), p.id).toBe(true);
    }
  });

  // (the Expanse is past the last gate: nobody there works for, or is hunted by, anybody the story left behind)
  it('names nobody from the story in the Expanse but the two who would go there', () => {
    for (const p of EXPANSE_POSTINGS) expect(JSON.stringify([p.who, p.note, p.scene.name, p.scene.goal, p.scene.win, p.scene.lose, p.scene.say, p.scene.threat, p.scene.actors]), p.id).not.toMatch(/Custody|Kellern|Governor|Calloway|Sentinel|Quiet Line|Kessel|Gang\b/);
  });
});

describe('the board at a dock', () => {
  it('shows two notes, puts up the third once one is done, and is empty when all are', () => {
    const w = road('y_nine'), jb = w.jobBoard, ids = ROAD_POSTINGS.y_nine!.map((p) => p.id);
    dockAt(w, w.bk!.port!.name);
    expect(jb.here(w)!.map((p) => p.def.id)).toEqual(ids.slice(0, 2));
    w.flags.add(`posted_y_nine_${ids[0]}`);
    expect(jb.here(w)!.map((p) => p.def.id)).toEqual(ids.slice(1, 3));
    for (const id of ids) w.flags.add(`posted_y_nine_${id}`);
    expect(jb.here(w)).toEqual([]);
  });

  it('is nowhere else: no board at Ringhold, the Factory Dock or the Last Toll', () => {
    for (const pick of HUB_PICKS) {
      const w = road(pick), stop = w.bk!.def.hub!.stop;
      if (w.bk!.port) dockAt(w, w.bk!.port.name);
      expect(!!w.jobBoard.here(w), stop).toBe(!!ROAD_POSTINGS[stop]);
    }
  });

  it('says in one line what is up, or what she has', () => {
    // (the line comes with the picture of the next one up: no browser here to draw it)
    vi.stubGlobal('Image', class { style = {}; addEventListener(): void { /* nothing loads */ } });
    const w = road('b_kessler');
    dockAt(w, w.bk!.port!.name);
    expect(boardLine(w)).toMatchObject({ line: '2 jobs up', has: false, open: true });
    w.flags.add('posted_b_kessler_ransom_crew');
    expect(boardLine(w)).toMatchObject({ line: '1 job up', open: true });
    w.jobBoard.take(w, 'drift_cache');
    expect(boardLine(w)).toMatchObject({ line: 'Yours: The Lost Cases', has: true, open: true });
    w.jobBoard.handBack(w);
    w.flags.add('posted_b_kessler_drift_cache');
    expect(boardLine(w)).toMatchObject({ line: 'No more jobs here', has: false, open: false });
    const none = road('h_forge');
    dockAt(none, none.bk!.port!.name);
    expect(boardLine(none)).toBeNull();
    vi.unstubAllGlobals();
  });

  it('leaves one done as a call, in a game from before, off the road’s board', () => {
    const w = road('halden', 7, ['job_needle_won']);
    dockAt(w, w.bk!.port!.name);
    expect(w.jobBoard.here(w)!.map((p) => p.def.id)).toEqual(['one_filter']);
  });

  it('gives her one at a time: another puts the first back up, and she can hand one back', () => {
    const w = road('halden'), jb = w.jobBoard;
    // (in flight there is no board to take one off)
    expect(jb.take(w, 'needle')).toBe(false);
    dockAt(w, w.bk!.port!.name);
    expect(jb.take(w, 'needle')).toBe(true);
    expect(jb.take(w, 'needle')).toBe(false);
    expect(jb.taken(w)!.def.id).toBe('needle');
    expect(jb.take(w, 'one_filter')).toBe(true);
    expect(jb.taken(w)!.def.id).toBe('one_filter');
    expect([...w.flags].filter((f) => f.startsWith('post_'))).toEqual(['post_halden_one_filter']);
    expect(w.navCourse).toBe(POST_COURSE);
    expect(jb.handBack(w)).toBe(true);
    expect([jb.taken(w), jb.led, w.navCourse]).toEqual([null, false, null]);
    expect(jb.here(w)).toHaveLength(2);
    expect(jb.handBack(w)).toBe(false);
  });
});

describe('a job off the board', () => {
  it('says nothing and sends nobody, left alone', () => {
    for (const w of [road('m_kessel'), sector(1)]) {
      for (const p of w.jobBoard.posts) { put(w, p); run(w, 2, (es) => { for (const e of es) expect(e.type === 'sectorEvent' && e.id === 'scene', p.def.id).toBe(false); }); expect(w.stage?.post ?? null, p.def.id).toBeNull(); }
      expect(navPlaces(w).some((p) => p.id === POST_COURSE)).toBe(false);
    }
  });

  it('is her course as she casts off, and starts when she gets there', () => {
    const w = road('b_kessler'), p = noteOf(w, 'ransom_crew'), b = w.bk!;
    dockAt(w, b.port!.name);
    w.jobBoard.take(w, 'ransom_crew');
    off(w);
    run(w, 0.5);
    const place = navPlaces(w).find((x) => x.id === POST_COURSE)!;
    expect([place.name, place.x, place.z]).toEqual(['The Ransom Crew', p.x, p.z]);
    const g = guideTarget(w)!;
    expect([g.x, g.z]).toEqual([p.x, p.z]);
    // near it, its people are there, and it waits for her
    const d = Math.hypot(b.port!.x - p.x, b.port!.z - p.z), ux = (b.port!.x - p.x) / d, uz = (b.port!.z - p.z) / d;
    const off_ = (x: World, far: number): void => put(x, p, ux * far, uz * far);
    off_(w, p.def.from + 120);
    run(w, 0.5);
    expect(w.stage!.post).toBe(p);
    expect(w.stage!.taken).toBe(false);
    expect(w.jobBoard.on(w)).toBe(false);
    off_(w, p.def.from - 10);
    const said: string[] = [];
    run(w, 0.5, (es) => { for (const e of es) said.push(e.type); });
    expect(w.jobBoard.on(w)).toBe(true);
    expect(w.stage!.line).toBe(p.def.scene.goal.line);
    expect(said).not.toContain('comms');
    // far off there is nobody yet, and they are put away again if she turns round before it has begun
    const v = road('b_kessler'), q = noteOf(v, 'ransom_crew');
    dockAt(v, v.bk!.port!.name); v.jobBoard.take(v, 'ransom_crew'); off(v);
    for (const [far, there] of [[1100, false], [q.def.from + 200, true], [1100, false]] as const) { off_(v, far); run(v, 0.3); expect(v.stage?.post === q, `${far}`).toBe(there); }
  });

  it('comes off the board when it is done, with the pay, and goes back up when it is lost, at no cost', () => {
    for (const end of ['won', 'lost'] as const) {
      const w = road('m_kessel', 7), jb = w.jobBoard, p = at(w, 'heavy_tanker'), had = w.cyrite, pay = jb.pay(w, p).cyrite;
      expect(jb.on(w), end).toBe(true);
      const before = { ...w.standing };
      (w.stage as unknown as { finish(w: World, r: string): void }).finish(w, end);
      const e = w.events.find((x) => x.type === 'jobEnd')!;
      expect(e, end).toMatchObject({ id: 'heavy_tanker', ok: end === 'won', again: end === 'lost' });
      expect(w.flags.has('posted_m_kessel_heavy_tanker'), end).toBe(end === 'won');
      expect(jb.taken(w), end).toBeNull();
      expect(w.navCourse, end).toBeNull();
      // (done in under half its time, it pays a quarter more)
      if (end === 'won') expect(w.cyrite - had).toBeGreaterThanOrEqual(pay); else { expect(w.cyrite).toBe(had); expect(w.standing).toEqual(before); }
      // no thread of the road's hears of it, and the chart is told nothing: it is not the system's own situation
      expect([...w.flags].filter((f) => f.startsWith('job_heavy_tanker')), end).toEqual([]);
      expect(w.stage!.conclude(w), end).toBeNull();
      dockAt(w, p.dock);
      w.flags.delete('posted_m_kessel_keep_distance');
      expect(jb.here(w)!.map((x) => x.def.id), end).toEqual(end === 'won' ? ['keep_distance'] : ['heavy_tanker', 'keep_distance']);
    }
  });

  it('is still hers after a wreck or a closed game, and has lapsed in the next system', () => {
    const w = road('halden');
    dockAt(w, w.bk!.port!.name);
    w.jobBoard.take(w, 'one_filter');
    const carried = w.carry().flags;
    const again = road('halden', 7, carried.filter((f) => f.startsWith('post')));
    expect(again.jobBoard.taken(again)!.def.id).toBe('one_filter');
    expect([again.navCourse, again.jobBoard.led]).toEqual([POST_COURSE, true]);
    const next = road('m_kessel', 7, ['post_halden_one_filter', 'posted_halden_needle']);
    expect([...next.flags].filter((f) => f.startsWith('post'))).toEqual([]);
    expect(next.jobBoard.taken(next)).toBeNull();
  });

  it('goes quietly when she hands it back with it under way', () => {
    const w = road('m_kessel'), p = at(w, 'heavy_tanker');
    expect(w.jobBoard.on(w)).toBe(true);
    dockAt(w, p.dock);
    w.events.length = 0;
    expect(w.jobBoard.handBack(w)).toBe(true);
    expect(w.events.some((e) => e.type === 'jobEnd')).toBe(false);
    expect([w.jobBoard.on(w), w.jobBoard.taken(w)]).toEqual([false, null]);
  });
});

describe('the story and the board', () => {
  /** Kessel Hold with its favour due (Ma Saffi's walk), and a job taken. */
  const due = (led = true): World => {
    const w = road('b_kessler', 7, ['kessler_met']);
    dockAt(w, w.bk!.port!.name);
    w.jobBoard.take(w, 'drift_cache');
    off(w);
    if (!led) setCourse(w, null);
    return w;
  };

  it('keeps the favour waiting while she is on her way to a job, and gives it its turn if she would rather', () => {
    const w = due();
    expect(w.hubNeed?.at).toBe('favour');
    run(w, 3);
    expect(w.stage?.def.id ?? null).not.toBe('recorder');
    // she sets her course for the story instead: it starts
    setCourse(w, null);
    run(w, 2);
    expect(w.stage?.def.id).toBe('recorder');
    expect(w.jobBoard.taken(w)!.def.id).toBe('drift_cache');
  });

  it('starts the favour all the same when she comes right to it', () => {
    const w = due(), f = FAVOURS.find((x) => x.stop === 'b_kessler')!;
    run(w, 1);
    expect(w.stage?.def.id ?? null).not.toBe(f.sit);
    const to = w.favourAt!;
    put(w, to, 60);
    run(w, 2);
    expect(w.stage?.def.id).toBe(f.sit);
  });

  it('never starts a job over a favour that is under way', () => {
    const w = road('b_kessler', 7, ['kessler_met']);
    run(w, 2);
    expect(w.stage?.def.id).toBe('recorder');
    const p = noteOf(w, 'drift_cache');
    dockAt(w, p.dock);
    w.jobBoard.take(w, 'drift_cache');
    off(w);
    put(w, p);
    run(w, 2);
    expect(w.stage?.def.id).toBe('recorder');
    expect(w.jobBoard.waiting(w)).toBeNull();
  });
});

describe('where they are', () => {
  /** Points along a job's ground. */
  const ground = (p: Post): Array<{ x: number; z: number }> => Array.from({ length: Math.ceil(p.def.reach / 40) + 1 }, (_, i) => { const a = Math.min(p.def.reach, i * 40); return { x: p.x + p.ux * a, z: p.z + p.uz * a }; });
  const near = (p: Post, q: { x: number; z: number }): number => Math.min(...ground(p).map((g) => Math.hypot(g.x - q.x, g.z - q.z)));

  it('puts every job on the road within 8.5 km of its dock, on ground of its own', () => {
    for (const stop of Object.keys(ROAD_POSTINGS)) for (const seed of [7, 100, 285, 470, 655]) {
      const w = road(stop, seed), b = w.bk!;
      expect(w.jobBoard.posts.map((p) => p.def.id), stop).toEqual(ROAD_POSTINGS[stop]!.map((p) => p.id));
      for (const p of w.jobBoard.posts) {
        const say = `${stop} ${p.def.id} seed ${seed}`;
        expect(w.jobBoard.away(w, p), say).toBeLessThan(850);
        expect(w.jobBoard.away(w, p), say).toBeGreaterThan(400);
        expect(near(p, b.port!), say).toBeGreaterThan(380);
        expect(near(p, { x: 0, z: 0 }), say).toBeGreaterThan(300);
        expect(near(p, b.lane), say).toBeGreaterThan(400);
        for (const a of b.areas!) expect(near(p, a) - a.r, `${say}, ${a.script}`).toBeGreaterThan(50);
        for (const s of b.sights ?? []) expect(near(p, s), `${say}, ${s.id}`).toBeGreaterThan(180);
        for (const [k, x] of Object.entries({ den: w.den, barge: w.barge, market: w.market, gantry: w.gantry, seed: w.thrSeed })) if (x) expect(near(p, x), `${say}, ${k}`).toBeGreaterThan(200);
        expect(near(p, w.favourAt!), `${say}, the favour`).toBeGreaterThan(150);
        // (a cloud, a static field or a well over a chase made a different job of it)
        for (const f of w.space!.features) if (FEATURES[f.def].layer !== 'far') expect(near(p, f) - f.r, `${say}, ${f.def}`).toBeGreaterThan(p.def.room * 0.5);
        for (const q of w.jobBoard.posts) if (q !== p) for (const g of ground(q)) expect(near(p, g), `${say}, ${q.def.id}`).toBeGreaterThan(300);
      }
    }
  });

  it('deals six to a sector of the Expanse, two at each hub, all eleven within two sectors, and never one twice in a sector', () => {
    for (const seed of [1, 7, 42, 999]) {
      const seen = new Set<string>();
      for (let n = 1; n <= 12; n++) {
        const ids = sectorJobs(seed, n, 6);
        expect(new Set(ids).size, `${seed} ${n}`).toBe(6);
        // (the same sector, looked at again, has the same ones)
        expect(sectorJobs(seed, n, 6)).toEqual(ids);
        if (n <= 2) for (const id of ids) seen.add(id);
      }
      expect(seen.size, `${seed}`).toBe(EXPANSE_POSTINGS.length);
    }
    const w = sector(2);
    // (a board is known by its dock's name, so no two in a sector may share one)
    expect(new Set(w.bk!.hubs!.map((h) => h.name)).size).toBe(3);
    for (const h of w.bk!.hubs!) { dockAt(w, h.name); expect(w.jobBoard.here(w), h.name).toHaveLength(ON_BOARD); }
  });

  it('puts every job in the Expanse 5.6 to 9 km from its hub, clear of the gate, the other hubs and the wild places', () => {
    for (const seed of [7, 31, 88]) for (let n = 1; n <= 5; n++) {
      const w = sector(n, seed), b = w.bk!;
      for (const p of w.jobBoard.posts) {
        const say = `sector ${n} seed ${seed} ${p.def.id}`;
        expect(w.jobBoard.away(w, p), say).toBeGreaterThanOrEqual(560);
        expect(w.jobBoard.away(w, p), say).toBeLessThanOrEqual(900);
        expect(near(p, b.lane), say).toBeGreaterThan(400);
        for (const h of b.hubs!) expect(near(p, h), `${say}, ${h.name}`).toBeGreaterThan(420);
        for (const f of w.space!.features) if (FEATURES[f.def].layer !== 'far') expect(near(p, f) - f.r, `${say}, ${f.def}`).toBeGreaterThan(p.def.room * 0.5);
      }
    }
  });
});

describe('how they play', () => {
  it('sends in ships that arrive: near enough to be kept, wherever a scene sends them from', () => {
    // (they started past the range she keeps hulls in until 2 January 2027, so the radio said two ships were coming and nobody came)
    const sent = [...ALL.map((p) => p.scene), ...SITUATIONS].filter((d) => d.threat);
    expect(sent.length).toBeGreaterThan(8);
    const w = road('m_kessel');
    for (const d of sent) {
      for (const a of w.aliens.splice(0)) void a;
      const st = new Stage({ ...d, needs: undefined, threat: { ...d.threat!, after: 0.1 }, goal: { ...d.goal, clear: undefined } }, 'x', w, { x: w.ship.x + 60, z: w.ship.z });
      w.stage = st;
      st.enter(w);
      const before = new Set(w.aliens.map((a) => a.id));
      let most = 0;
      run(w, 1.5, () => { most = Math.max(most, w.aliens.filter((a) => !before.has(a.id) && a.variant === d.threat!.variant).length); });
      const left = w.aliens.filter((a) => !before.has(a.id) && a.variant === d.threat!.variant);
      expect(left.length, d.id).toBeGreaterThanOrEqual(d.threat!.n);
      for (const a of left) expect(Math.hypot(a.x - w.ship.x, a.z - w.ship.z), d.id).toBeLessThan(CULL);
      w.stage = null;
    }
  });

  it('lays a race where its note is, with the rival on the start line', () => {
    const w = road('halden'), p = at(w, 'needle'), st = w.stage!, pts = st.pins;
    expect(pts).toHaveLength(6);
    for (const q of pts) expect(Math.hypot(q.x - p.x, q.z - p.z)).toBeLessThan(p.def.reach + 120);
    const rival = (st.run as unknown as { rival: Alien }).rival;
    expect(Math.hypot(rival.x - p.x, rival.z - p.z)).toBeLessThan(40);
    // nobody moves her there, and nobody shoots at her in it
    expect(p.def.scene.threat).toBeUndefined();
  });

  it('puts its rocks where they were meant, as she comes near them', () => {
    // (the rocks she flies among wrap round her, so one laid far off turned up somewhere else: sim/field.ts `due`)
    const w = road('halden'), p = at(w, 'needle'), pts = w.stage!.pins.map((q) => ({ x: q.x, z: q.z }));
    const meant = w.field.due.map((d) => ({ x: d.x, z: d.z }));
    expect(meant.length).toBeGreaterThan(20);
    for (const m of meant) expect(Math.hypot(m.x - p.x, m.z - p.z)).toBeLessThan(p.def.reach + 200);
    for (const q of pts) { put(w, q); w.step(STEP, NO); for (const m of meant.filter((d) => Math.hypot(d.x - q.x, d.z - q.z) < 90)) expect(w.field.rocks.some((r) => Math.hypot(r.x - m.x, r.z - m.z) < r.r + 6), `${Math.round(m.x)},${Math.round(m.z)}`).toBe(true); }
  });

  it('follows Tarik round a bend, out to one side and back out to the other', () => {
    const w = road('d_lantern'), p = at(w, 'tarik_bend'), lead = w.stage!.actors[0]!;
    let right = 0, left = 0;
    run(w, 60, () => {
      put(w, lead, 0, 14);
      const off = (lead.x - p.x) * -p.uz + (lead.z - p.z) * p.ux;
      right = Math.max(right, off); left = Math.min(left, off);
      return !!w.stage?.result || !w.stage;
    });
    expect(w.stage?.result).toBe('won');
    expect(right).toBeGreaterThan(60);
    expect(left).toBeLessThan(-60);
  });

  it('never loses her the person she is flying with to a stray shot, or to a rock', () => {
    // (one bolt at a raider that went wide sent Tarik off and lost the job, and so did his fourth rock: three flights in ten)
    const w = road('d_lantern');
    at(w, 'tarik_bend');
    const lead = w.stage!.actors[0]!, hp = lead.hp;
    for (const by of ['laser', 'torpedo', 'mine', 'arc', 'plasma', 'ram', 'hazard'] as const) w.hurtAlien(lead, 50, by, lead.x, 0, lead.z);
    run(w, 0.2);
    expect([lead.hp, lead.fleeing, w.stage!.taken, w.stage!.result]).toEqual([hp, false, true, null]);
    // she still loses him by falling behind
    run(w, 20, () => { put(w, lead, 400); return !!w.stage?.result; });
    expect(w.stage?.result).toBe('lost');
  });

  it('is heard out of a patrol’s sight, and lost in it', () => {
    const w = road('m_kessel'), p = at(w, 'keep_distance'), job = w.stage!.run!;
    const far = (): { x: number; z: number } => {
      // the spot in the inner ring that is furthest from every sweep
      let best = { x: p.x, z: p.z }, most = -Infinity;
      for (let i = 0; i < 24; i++) for (const r of [0, 60, 120]) { const q = { x: p.x + Math.cos(i / 24 * Math.PI * 2) * r, z: p.z + Math.sin(i / 24 * Math.PI * 2) * r }, d = Math.min(...job.sweeps(w).map((a) => Math.hypot(a.x - q.x, a.z - q.z) - a.r)); if (d > most) { most = d; best = q; } }
      return best;
    };
    expect(job.sweeps(w)).toHaveLength(4);
    put(w, far());
    run(w, 9, () => { put(w, far()); });
    expect(w.stage!.result ?? 'on').toBe('on');
    expect(job.reads).toBeGreaterThan(0);
    // (into the nearest one's sweep, and it builds until they have her)
    run(w, 30, () => { const a = job.sweeps(w)[0]; if (a) put(w, a, 6); return !!w.stage?.result; });
    expect(w.stage?.result).toBe('lost');
    expect(w.jobBoard.here((dockAt(w, p.dock), w))!.map((x) => x.def.id)).toContain('keep_distance');
  });

  it('has her get clear with what she picked up, and only then sends whoever was watching it', () => {
    const w = road('y_nine'), p = at(w, 'dead_drop'), before = w.aliens.length;
    run(w, 3);
    expect(w.aliens.filter((a) => a.variant === 'scout' && !a.ward)).toHaveLength(0);
    run(w, 30, () => { put(w, p, 3); return w.stage!.line === p.def.scene.goal.then; });
    expect(w.stage!.line).toBe('Get clear of the beacon');
    expect(w.stage!.result).toBeNull();
    run(w, 1);
    expect(w.aliens.length).toBeGreaterThan(before);
    put(w, p, p.def.scene.goal.clear! + 10);
    run(w, 0.2);
    expect(w.stage?.result).toBe('won');
  });

  it('lets a raider who has run for it go: nobody has to chase one across the system', () => {
    const w = road('y_nine');
    at(w, 'kill_zone');
    const foes = w.aliens.filter((a) => a.job);
    expect(foes.length).toBeGreaterThan(2);
    for (const a of foes) { a.fleeing = true; a.x += 600; }
    run(w, 1);
    expect(w.stage?.result).toBe('won');
    // ...while she is there. Gone off somewhere else herself, she has not cleared anything
    const v = road('y_nine'), q = at(v, 'kill_zone');
    for (const a of v.aliens) if (a.job) { a.fleeing = true; a.x += 600; }
    put(v, q, 1500);
    run(v, 1);
    expect(v.stage?.result ?? null).toBeNull();
  });

  it('never blows up what it asks her to stop', () => {
    const w = road('b_kessler');
    at(w, 'ransom_crew');
    const ship = w.aliens.find((a) => a.job && a.ward)!;
    w.hurtAlien(ship, 1e6, 'laser', ship.x, 0, ship.z);
    expect(ship.hp).toBeGreaterThan(0);
    run(w, 1);
    expect(w.stage?.result).not.toBe('lost');
  });
});

describe('in the Expanse', () => {
  let w: World;
  beforeAll(() => { w = sector(3); });

  it('holds the raids off while she is on a job, and not while she is only on her way', () => {
    const p = w.jobBoard.posts.find((x) => x.def.reach === 0)!;
    at(w, p.def.id);
    expect(w.jobBoard.on(w)).toBe(true);
    w.raids!.next = w.runTime + 0.2;
    const n = w.raids!.n;
    run(w, 2, () => !w.jobBoard.on(w));
    expect(w.raids!.n).toBe(n);
  });

  it('keeps the raiders away for a while, after a job that was about them', () => {
    for (let n = 1; n <= 3; n++) {
      const v = sector(n), p = v.jobBoard.posts.find((x) => x.def.calm);
      if (!p) continue;
      at(v, p.def.id);
      (v.stage as unknown as { finish(w: World, r: string): void }).finish(v, 'won');
      expect(v.raids!.next - v.runTime).toBeGreaterThanOrEqual(p.def.calm!);
      return;
    }
    throw new Error('no such job in three sectors');
  });
});
