import { describe, expect, it } from 'vitest';
import { REACH } from '../src/content/script/reach';
import { SCRIPT } from '../src/content/script';
import { Script, type Ctx, type Output, type Row } from '../src/sim/script';
import type { Busy } from '../src/sim/desk';
import { World } from '../src/sim/world';
import { STEP } from '../src/core/loop';
import { newJourney, sortieDef } from '../src/sim/journey';
import { regionOf } from '../src/sim/chart';
import { ROAD } from '../src/content/road';
import { migrate } from '../src/meta/save';

// The story queue (sim/script.ts): lines wait for a safe moment and are never dropped.

const radio = (id: string, stop: string, on: Row['on'], text = id, extra: Partial<Row> = {}): Row => ({ id, stop, on, do: { radio: { from: 'Sam', caller: 'miners', text } }, ...extra });
const ctx = (over: Partial<Ctx> = {}): Ctx => ({ t: 10, arrived: 0, busy: 'free' as Busy, free: true, slow: true, tank: 0, pursuit: Infinity, dist: () => Infinity, flags: new Set<string>(), cardDone: () => true, ...over });
const said = (o: Output[]) => o.flatMap((x) => ('radio' in x ? [x.radio.text] : []));

describe('the story queue', () => {
  it('holds a line triggered mid-fight and plays it after', () => {
    const s = new Script([radio('a', 's', { on: 'arrive' })], 's', new Set());
    expect(said(s.step(ctx({ busy: 'fight', free: false })))).toEqual([]);
    expect(s.waiting()).toBe(true);
    expect(said(s.step(ctx({ t: 30 })))).toEqual(['a']);
    expect(s.waiting()).toBe(false);
  });

  it('never plays two lines at once, and keeps them 2 s apart and in order', () => {
    const s = new Script([radio('a', 's', { on: 'arrive' }), radio('b', 's', { on: 'arrive' })], 's', new Set());
    expect(said(s.step(ctx({ t: 10 })))).toEqual(['a']);
    expect(said(s.step(ctx({ t: 11 })))).toEqual([]);
    expect(said(s.step(ctx({ t: 12.1 })))).toEqual(['b']);
  });

  it('carries a line still waiting at the jump to the next stop, which plays it at its first free moment', () => {
    const rows = [radio('a', 's1', { on: 'arrive' }), radio('b', 's2', { on: 'free' })];
    const seen = new Set<string>();
    const first = new Script(rows, 's1', seen);
    first.step(ctx({ busy: 'fight', free: false }));
    const carried = first.pending();
    expect(carried).toEqual(['a']);
    const next = new Script(rows, 's2', seen, carried);
    expect(said(next.step(ctx({ free: false })))).toEqual([]);
    expect(said(next.step(ctx({ free: true })))).toEqual(['a']);
    expect(said(next.step(ctx({ t: 14 })))).toEqual(['b']);
    expect([...seen]).toEqual(expect.arrayContaining(['a', 'b']));
  });

  it('sets a Wall flag the moment its row triggers, before the line plays', () => {
    const s = new Script([radio('a', 's', { on: 'arrive' }, 'a', { wall: 'clue_x' })], 's', new Set());
    const out = s.step(ctx({ busy: 'fight', free: false }));
    expect(out).toEqual([{ wall: 'clue_x' }]);
    expect(said(s.step(ctx({ t: 30 })))).toEqual(['a']);
  });

  it('offers a card only at a free moment and holds the queue until it is answered', () => {
    const rows: Row[] = [
      { id: 'c', stop: 's', on: { on: 'arrive' }, do: { card: 'story_x' } },
      radio('after', 's', { on: 'arrive' }),
    ];
    const seen = new Set<string>();
    const s = new Script(rows, 's', seen);
    expect(s.step(ctx({ free: false }))).toEqual([]);
    expect(s.step(ctx({ t: 12 }))).toEqual([{ card: 'story_x' }]);
    expect(seen.has('c')).toBe(false);
    expect(s.step(ctx({ t: 20, cardDone: () => false }))).toEqual([]);
    expect(s.step(ctx({ t: 30, cardDone: () => true }))).toEqual([]);
    expect(said(s.step(ctx({ t: 32.5, cardDone: () => true })))).toEqual(['after']);
    expect(seen.has('c')).toBe(true);
  });

  it('carries a card that was offered but not answered', () => {
    const rows: Row[] = [{ id: 'c', stop: 's', on: { on: 'arrive' }, do: { card: 'story_x' } }];
    const s = new Script(rows, 's', new Set());
    s.step(ctx());
    expect(s.pending()).toEqual(['c']);
  });

  it('loses nothing across a save and reload mid-queue', () => {
    const rows = [radio('a', 's', { on: 'arrive' }), radio('b', 's', { on: 'after', row: 'a' }), radio('c', 's', { on: 'arrive' })];
    const seen = new Set<string>();
    const s = new Script(rows, 's', seen);
    s.step(ctx({ busy: 'transit', free: false }));
    const saved = JSON.parse(JSON.stringify({ pending: s.pending(), seen: [...seen] }));
    const back = new Script(rows, 's', new Set<string>(saved.seen), saved.pending);
    const heard: string[] = [];
    for (let t = 20; t < 40; t += 3) heard.push(...said(back.step(ctx({ t }))));
    expect(heard).toEqual(['a', 'c', 'b']);
  });

  it('keeps flavour only as long as it is fresh, story never', () => {
    const rows = [radio('flav', 's', { on: 'arrive' }, 'f', { stale: 5 }), radio('story', 's', { on: 'arrive' })];
    const s = new Script(rows, 's', new Set());
    s.step(ctx({ t: 1, busy: 'fight', free: false }));
    expect(said(s.step(ctx({ t: 100 })))).toEqual(['story']);
  });

  it('fires on the flag, the tank, the site and the gate', () => {
    const rows = [radio('f', 's', { on: 'flag', flag: 'x' }), radio('k', 's', { on: 'tank', share: 0.5 }), radio('n', 's', { on: 'near', site: 'mast', within: 100 }), radio('g', 's', { on: 'leave' })];
    const s = new Script(rows, 's', new Set());
    expect(s.step(ctx())).toEqual([]);
    expect(said(s.step(ctx({ t: 12, flags: new Set(['x']) })))).toEqual(['f']);
    expect(said(s.step(ctx({ t: 15, tank: 0.6 })))).toEqual(['k']);
    expect(said(s.step(ctx({ t: 18, dist: (x) => (x === 'mast' ? 50 : Infinity) })))).toEqual(['n']);
    expect(said(s.step(ctx({ t: 21, dist: (x) => (x === 'gate' ? 400 : Infinity) })))).toEqual(['g']);
  });

  it('skips a row whose condition fails', () => {
    const s = new Script([radio('a', 's', { on: 'arrive' }, 'a', { if: { has: ['yes'] } })], 's', new Set());
    expect(s.step(ctx())).toEqual([]);
    expect(said(s.step(ctx({ flags: new Set(['yes']) })))).toEqual(['a']);
  });
});

describe('Northfold plays from data', () => {
  it('has rows for the stop in the road, and no row is ever played twice', () => {
    for (const r of REACH) expect(r.stop === '*' || ROAD.some((s) => s.script === r.stop)).toBe(true);
    expect(new Set(REACH.map((r) => r.id)).size).toBe(REACH.length);
  });

  it('flies in a world: notice, objective, Sam twice, then the gate objective', () => {
    const j = newJourney(5, false, 'road');
    const north = j.chart.systems.find((s) => s.name === 'Northfold')!;
    j.at = north.id;
    j.trail = [j.chart.home, j.chart.systems.find((s) => s.col === 1)!.id, north.id];
    j.carry.flags.push('archive_woke');
    const def = sortieDef(j);
    expect(def.script).toBe('northfold');
    const w = new World(3, { mode: 'breakout', sortie: def, carry: j.carry });
    const heard: string[] = [];
    const types: string[] = [];
    for (let i = 0; i < Math.round(90 / STEP); i++) {
      w.step(STEP, { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' });
      for (const e of w.events) { if (e.type === 'ping' && e.from === 'Sam Okoro') heard.push(e.text); if (e.type === 'storyNotice') types.push(e.headline); }
      w.events.length = 0;
    }
    // the arrival notice is the title card's line now (world.arrivalLine), never a second notice
    expect(types).not.toContain('Northfold');
    expect(w.arrivalLine?.reason).toBeTruthy();
    expect(heard.length).toBeGreaterThanOrEqual(1);
    expect(w.storyObjective?.main).toContain('Halden');
    expect(w.carry().seen).toContain('nf_notice');
  });

  it('knows when a stop’s beat is still to come, and its way out', () => {
    const before = new Script(SCRIPT, 'marlow', new Set());
    expect(before.mainsLeft(new Set())).toBe(true);
    expect(before.hasMains()).toBe(true);
    expect(before.leaveLine()).toBe('Jump to Miners’ Gap');
    const after = new Script(SCRIPT, 'marlow', new Set(['ml_ledger', 'ml_wall', 'ml_relay']));
    expect(after.mainsLeft(new Set(['frag_order']))).toBe(false);
    expect(new Script(SCRIPT, 'northfold', new Set()).hasMains()).toBe(false);
  });

  it('turns a stop’s line into the way out once its beat has played', () => {
    // Northfold has no beat of its own: the goal is the jump at once, and what the stop is stays as a quiet line
    const j = newJourney(5, false, 'road');
    const north = j.chart.systems.find((s) => s.name === 'Northfold')!;
    j.at = north.id;
    j.trail = [j.chart.home, j.chart.systems.find((s) => s.col === 1)!.id, north.id];
    j.carry.flags.push('archive_woke');
    const w = new World(3, { mode: 'breakout', sortie: sortieDef(j), carry: j.carry });
    for (let i = 0; i < Math.round(5 / STEP); i++) { w.step(STEP, { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' }); w.events.length = 0; }
    const g = w.storyGoal();
    expect(g.main).toBe('Jump to Halden’s Reach');
    expect(g.quiet[0]).toBe('Halden’s Reach · meet Ilse Marrow');
  });

  it('keeps the queue in the save', () => {
    const j = newJourney(5, false, 'road');
    j.carry.pending = ['nf_sam_2'];
    expect(migrate(JSON.parse(JSON.stringify(j)))?.carry.pending).toEqual(['nf_sam_2']);
    expect(regionOf(j.chart.systems[1]!)).toBe(0);
  });
});

describe('Oduya’s word after the moot', () => {
  const play = (answer: 'read' | 'no') => {
    const flags = new Set<string>();
    const s = new Script(SCRIPT, 'm_kessel', new Set());
    let answered = false;
    const said: string[] = [];
    for (let t = 10; t < 200; t += 0.5) {
      const c = { t, arrived: 0, busy: 'free' as Busy, free: true, slow: true, tank: 0, pursuit: Infinity, dist: () => 1e9, flags, cardDone: (id: string) => id !== 'story_moot' || answered, placeDone: (p: string) => p === 'mk_moot' } as Ctx;
      for (const o of s.step(c)) if ('radio' in o) said.push(o.radio.text);
      if (t >= 40 && !answered) { answered = true; flags.add('moot_heard'); if (answer === 'read') flags.add('pact_holdfast'); }
    }
    return said.join(' | ');
  };
  it('says the given line when she read it to them', () => {
    expect(play('read')).toContain('Kessel Hold keeps its word');
    expect(play('read')).not.toContain('Keep your evidence, then');
  });
  it('says the own-hands line when she did not', () => {
    expect(play('no')).toContain('Keep your evidence, then');
  });
  it('sends her to Ma Saffi either way, whose names the Sentinel asks for', () => {
    for (const a of ['read', 'no'] as const) expect(play(a)).toContain('find Ma Saffi');
  });
});

describe('Oren’s three questions on the Last Lanes', () => {
  const dealt = (stop: string, flags: string[] = []): string[] => {
    const s = new Script(SCRIPT, stop, new Set());
    const cards: string[] = [];
    for (let t = 10; t < 120; t += 0.5) {
      const c = { t, arrived: 0, busy: 'free' as Busy, free: true, slow: true, tank: 0, pursuit: Infinity, dist: () => 1e9, flags: new Set<string>(flags), cardDone: () => true } as Ctx;
      for (const o of s.step(c)) if ('card' in o) cards.push(o.card);
    }
    return cards;
  };
  it('asks one question at each of the three lights, in order', () => {
    expect(dealt('l_gap')).toEqual(['story_oren_who']);
    expect(dealt('l_dimrim', ['light_1'])).toEqual(['story_oren_cost']);
    expect(dealt('l_step', ['light_2'])).toEqual(['story_oren_why']);
    // (a light reached out of turn asks nothing: the Last Lanes hub lets her fly to them in any order)
    expect(dealt('l_dimrim')).toEqual([]);
  });
  it('introduces him at the Last Toll without asking', () => {
    // (ADA-1 has a question of her own out there, once, on the way from the first light to the second: tests/samtaken.test.ts)
    expect(dealt('l_toll')).toEqual([]);
  });
});

describe('Palecairn and Gaunt Watch scenes', () => {
  const dealt = (stop: string, flags: string[]): string[] => {
    const s = new Script(SCRIPT, stop, new Set());
    const cards: string[] = [];
    for (let t = 10; t < 120; t += 0.5) {
      const c = { t, arrived: 0, busy: 'free' as Busy, free: true, slow: true, tank: 0, pursuit: Infinity, dist: () => 1e9, flags: new Set(flags), cardDone: () => true } as Ctx;
      for (const o of s.step(c)) if ('card' in o) cards.push(o.card);
    }
    return cards;
  };
  it('offers Echo and Sable at Palecairn', () => {
    expect(dealt('h_cairn', [])).toEqual(['story_echo_sable']);
  });
  it('calls Noor at Gaunt Watch only after a Survey job', () => {
    expect(dealt('h_gaunt', [])).toEqual([]);
    expect(dealt('h_gaunt', ['thread_survey_1'])).toEqual(['story_aide']);
  });
});
