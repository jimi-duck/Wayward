import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { BOARDS, boardFlag, SEEN } from '../src/content/board';
import { HELD_FLAG } from '../src/content/capture';
import { meetAt } from '../src/content/hubs';
import { SCRIPT } from '../src/content/script';
import { SITUATIONS, SITUATION_BY_ID } from '../src/content/situations';
import { Desk } from '../src/sim/desk';
import { derive } from '../src/sim/evidence';
import { jobReward } from '../src/sim/jobpay';
import { endSortie, sortieDef, type Journey } from '../src/sim/journey';
import { relayOf } from '../src/sim/breakout';
import { Rng } from '../src/sim/rng';
import { ARRIVAL_STALE, Script, type Ctx, type Output, type Row } from '../src/sim/script';
import { journeyAtHub, type HubPick } from '../src/sim/skip';
import { World } from '../src/sim/world';

// The story plays as it is written (docs/BALANCE-PACING.md): each of these was found on 25 December 2026 by flying the whole road and
// writing down everything the player is shown.

const NO = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' } as const;
const radio = (id: string, on: Row['on'], extra: Partial<Row> = {}): Row => ({ id, stop: 's', on, do: { radio: { from: 'Sam', caller: 'miners', text: id } }, ...extra });
const ctx = (over: Partial<Ctx> = {}): Ctx => ({ t: 10, arrived: 0, busy: 'free', free: true, slow: true, tank: 0, pursuit: Infinity, dist: () => Infinity, flags: new Set<string>(), cardDone: () => true, ...over });
const said = (o: Output[]) => o.flatMap((x) => ('radio' in x ? [x.radio.text] : []));

/** A hub flown from its start with nobody after her. */
function hub(pick: HubPick, ...flags: string[]): { j: Journey; w: World } {
  const j = journeyAtHub(7, undefined, pick);
  j.status = 'sortie';
  j.carry.flags.push(...flags);
  return { j, w: new World(11, { mode: 'breakout', sortie: { ...sortieDef(j), pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, blockade: false, place: null, thren: 0, calloway: Infinity }, carry: j.carry }) };
}
/** Hold her at a spot until `until`; other cards get their first answer. */
function hold(w: World, secs: number, at: { x: number; z: number }, until: () => boolean = () => false): void {
  for (let i = 0; i < secs / STEP && !until(); i++) {
    const open = w.comms ?? w.call;
    if (open) { w.answer(open.def.choices[0]!.id); continue; }
    w.ship.x = at.x; w.ship.z = at.z; w.ship.vx = w.ship.vz = 0; w.ship.invuln = 99;
    w.step(STEP, NO);
  }
}

describe('the story’s lines', () => {
  it('go on from a line heard on an earlier visit: a wreck between the two does not cut the chain', () => {
    const rows = [radio('a', { on: 'arrive' }), radio('b', { on: 'after', row: 'a', delay: 5 })];
    const s = new Script(rows, 's', new Set(['a']));
    expect(said(s.step(ctx({ t: 3 })))).toEqual([]);
    expect(said(s.step(ctx({ t: 6 })))).toEqual(['b']);
  });

  it('do not wait behind news carried from the last system', () => {
    const rows = [radio('news', { on: 'arrive' }), { ...radio('here', { on: 'arrive' }), stop: 't' }];
    const s = new Script(rows, 't', new Set(), ['news']);
    // a job is on, so the news waits; this system's own line does not
    expect(said(s.step(ctx({ free: false })))).toEqual(['here']);
    expect(said(s.step(ctx({ t: 20, free: false })))).toEqual([]);
    expect(said(s.step(ctx({ t: 30 })))).toEqual(['news']);
  });

  it('drop an arrival’s notice once she has long arrived', () => {
    const row: Row = { id: 'n', stop: 's', on: { on: 'arrive' }, do: { notice: { tone: 'teal', headline: 'Kessel Hold' } } };
    const late = new Script([row], 's', new Set()), soon = new Script([row], 's', new Set());
    for (const s of [late, soon]) s.step(ctx({ t: 1, busy: 'fight', free: false }));
    expect(soon.step(ctx({ t: ARRIVAL_STALE - 5 })).length).toBe(1);
    expect(late.step(ctx({ t: ARRIVAL_STALE + 5 }))).toEqual([]);
  });

  it('answer a job as it ends, ahead of what was already waiting', () => {
    const rows = [radio('a', { on: 'arrive' }), radio('b', { on: 'arrive' }), radio('thanks', { on: 'flag', flag: 'job_lifeboat_won' })];
    const s = new Script(rows, 's', new Set());
    expect(said(s.step(ctx({ t: 10 })))).toEqual(['a']);
    expect(said(s.step(ctx({ t: 13, flags: new Set(['job_lifeboat_won']) })))).toEqual(['thanks']);
  });

  it('open a card that belongs to the one just answered at once, as one scene', () => {
    const rows: Row[] = [
      { id: 'one', stop: 's', on: { on: 'arrive' }, do: { card: 'story_a' } },
      { id: 'two', stop: 's', on: { on: 'after', row: 'one', delay: 1 }, do: { card: 'story_b' } },
    ];
    const s = new Script(rows, 's', new Set());
    let open = true;
    const at = (t: number) => s.step(ctx({ t, free: t > 100, cardDone: () => !open })).filter((o): o is Extract<Output, { card: string }> => 'card' in o);
    s.step(ctx({ t: 5, cardDone: () => false }));
    open = false;
    // (nothing else would let a card through here: the moment is not free)
    const next = [...at(8), ...at(9.1), ...at(9.6)];
    expect(next.map((o) => [o.card, o.now])).toEqual([['story_b', true]]);
  });
});

describe('a wreck', () => {
  it('at the last gate is a wreck, not the end of the journey, with Calloway in the system or not', () => {
    const { j } = hub('last');
    const wane = j.chart.systems.find((s) => s.name === 'Wane Rest')!;
    j.at = wane.id; j.trail.push(wane.id); j.dest = j.chart.edge;
    const w = new World(11, { mode: 'breakout', sortie: sortieDef(j), carry: j.carry });
    const out = endSortie(j, { ...w.result(), ended: 'destroyed', calloway: true });
    expect(out.kind).toBe('adrift');
    expect(j.status).toBe('sortie');
    expect(j.at).toBe(wane.id);
  });

  it('with Calloway in the system is a scene aboard the Patience on any road stop', () => {
    for (const name of ['Rift', 'Scrapgate', 'Tollgate']) {
      const { j } = hub('last');
      const s = j.chart.systems.find((x) => x.name === name || x.name === `The ${name}`)!;
      j.at = s.id; j.trail.push(s.id);
      let held = 0;
      for (let n = 0; n < 40 && !held; n++) {
        const k: Journey = JSON.parse(JSON.stringify(j));
        k.day += n;
        const w = new World(11, { mode: 'breakout', sortie: sortieDef(k), carry: k.carry });
        const out = endSortie(k, { ...w.result(), ended: 'destroyed', calloway: true });
        expect(['adrift', 'held'], name).toContain(out.kind);
        expect(k.status, name).toBe('sortie');
        if (out.kind === 'held') { held++; expect(k.carry.flags).toContain(HELD_FLAG); expect(k.at).toBe(s.id); }
      }
    }
  });
});

describe('a Sentinel’s questions', () => {
  it('are asked from where they were cut short: a wreck between two of them does not leave it listening for ever', () => {
    const board = BOARDS.find((b) => b.stop === 'halden')!;
    const { w } = hub('halden', 'ilse_lead', 'brook_met', 'restocked_halden', 'ilse_met', 'frag_order', 'order_aboard', 'clue_order_sig', 'copy_warden', 'ada_named', 'berth_halden_dock', `board_asked_halden`, boardFlag(board.cards[0]!, true));
    const mast = relayOf(w.bk!)!;
    hold(w, 90, { x: mast.x + 20, z: mast.z }, () => w.comms?.def.id === board.cards[1]);
    expect(w.comms?.def.id).toBe(board.cards[1]);
  });
});

describe('a job’s call', () => {
  const card = { id: 'sc_test' } as never;
  it('does not ring on the gate’s doorstep, and holds nothing of the story back while it waits', () => {
    const d = new Desk(new Rng(1), 0);
    d.offer(card, 'important', 0, false, true, true);
    d.waitGate = true;
    expect(d.next('free', 500)).toBeNull();
    // (Oren's third question waited for this call, and this call for Oren)
    expect(d.eagerWaiting()).toBe(false);
    d.offer({ id: 'story_brook_road' } as never, 'major', 0, false, true);
    expect(d.next('free', 500)?.def.id).toBe('story_brook_road');
    d.waitGate = false;
    expect(d.eagerWaiting()).toBe(true);
    expect(d.next('free', 500)?.def.id).toBe('sc_test');
  });

  it('waits its turn at Oren’s light: he asks first', () => {
    const { w } = hub('last', 'light_1', 'light_2');
    const at = w.bk!.areas!.find((a) => a.script === 'l_step')!;
    hold(w, 12, at);
    w.desk.offer({ id: 'sc_test', from: '', title: '', text: '', choices: [{ id: 'ok', label: 'ok', tone: 'honest', hint: '', win: { text: '' } }] } as never, 'important', w.runTime, false, true, true);
    hold(w, 40, at, () => w.comms?.def.id === 'story_oren_why');
    expect(w.comms?.def.id).toBe('story_oren_why');
  });

  it('stands its work off the dock, on the way to the gate, never inside the berth', () => {
    let stood = 0;
    for (const pick of ['halden', 'yards', 'deep', 'belt'] as const) {
      const { w } = hub(pick);
      const b = w.bk!, port = b.port;
      if (!port) continue;
      const area = b.areas?.find((a) => b.def.areaJobs?.[a.script] && Math.hypot(a.x - port.x, a.z - port.z) < 60);
      if (!area) continue;
      hold(w, 30, area, () => !!w.stage && w.stage.def.id === b.def.areaJobs![area.script]!.sit);
      if (w.stage?.def.id !== b.def.areaJobs![area.script]!.sit) continue;
      stood++;
      expect(Math.hypot(w.stage.x - port.x, w.stage.z - port.z), pick).toBeGreaterThan(100);
    }
    expect(stood).toBeGreaterThan(0);
  });

  it('promises the quick bonus only on a job with a clock', () => {
    const num = (n: number) => String(n);
    const clocked = SITUATIONS.find((s) => s.goal.limit > 0 && typeof s.win?.chits === 'number')!, open = SITUATIONS.find((s) => s.goal.limit === 0 && s.goal.kind === 'defend' && typeof s.win?.chits === 'number')!;
    const pay = (id: string) => Number(jobReward(id, SITUATION_BY_ID[id]!.win!, 1, num)[0]!.match(/\d+/)![0]);
    const flat = (id: string) => pay(id) / (SITUATION_BY_ID[id]!.win!.chits as number);
    expect(flat(clocked.id)).toBeGreaterThan(flat(open.id) * 1.15);
  });
});

describe('who comes to the Threshold', () => {
  const after = (...flags: string[]) => { const f = new Set(flags); derive(f); return f; };
  it('is who she helped, unless her last job was done against them', () => {
    expect(after('drift_walked').has('drift_stands')).toBe(true);
    expect(after('drift_walked', 'job_drift_cache_won').has('drift_stands')).toBe(false);
    expect(after('drift_walked', 'job_drift_cache_winch').has('drift_stands')).toBe(false);
    // the Quiet Line: two of Pike's jobs, or his last run, and never after selling it
    expect(after('job_nothing_to_declare_won').has('line_stands')).toBe(false);
    expect(after('job_nothing_to_declare_won', 'job_the_witness_won').has('line_stands')).toBe(true);
    expect(after('job_dead_drop_won').has('line_stands')).toBe(true);
    expect(after('job_dead_drop_won', 'job_dead_drop_tell', 'job_nothing_to_declare_won', 'job_the_witness_won').has('line_stands')).toBe(false);
    // and it is worked out afresh: a change of heart takes them away again
    const f = after('drift_walked');
    f.add('job_drift_cache_won');
    derive(f);
    expect(f.has('drift_stands')).toBe(false);
  });
});

describe('what a Sentinel saw her do', () => {
  it('is something she can have done: every flag it goes by is set somewhere', () => {
    const jobs = new Set(SITUATIONS.map((s) => s.id));
    const set = new Set(SITUATIONS.flatMap((s) => [s.win, s.lose].flatMap((o) => [o?.flag ?? []].flat())));
    for (const [stop, rows] of Object.entries(SEEN)) for (const r of rows) for (const f of [...r.good, ...r.dark]) {
      const job = /^job_(.+)_(won|lost|declined|ignored|[a-z]+)$/.exec(f);
      expect(set.has(f) || (!!job && jobs.has(job[1]!)), `${stop}: ${f}`).toBe(true);
    }
  });
});

describe('Halden’s Reach', () => {
  it('keeps its debris ring off every straight way the story sends her', () => {
    const { w } = hub('halden');
    const b = w.bk!, ilse = meetAt(b.def.hub!, b), mast = relayOf(b)!, dead = w.severance.dead!;
    const legs = [[{ x: 0, z: 0 }, b.port!], [b.port!, ilse], [ilse, mast], [mast, b.lane]] as const;
    for (const [a, c] of legs) {
      const dx = c.x - a.x, dz = c.z - a.z, k = Math.max(0, Math.min(1, ((dead.x - a.x) * dx + (dead.z - a.z) * dz) / (dx * dx + dz * dz)));
      // the ring is 62 across from its middle, 14 deep
      expect(Math.hypot(a.x + dx * k - dead.x, a.z + dz * k - dead.z)).toBeGreaterThan(62 + 14 + 30);
    }
  });
});

describe('Calloway’s offer of a new name', () => {
  it('is made at the Slow Door, where she has to wait', () => {
    const row = SCRIPT.find((r) => 'card' in r.do && r.do.card === 'offer_identity')!;
    expect(row.stop).toBe('slowdoor');
    const s = new Script(SCRIPT, 'slowdoor', new Set());
    const cards: string[] = [];
    for (let t = 0; t < 120 && !cards.includes('offer_identity'); t += 0.5) for (const o of s.step(ctx({ t, flags: new Set(['on_road', 'hubs', 'archive_woke']) }))) if ('card' in o) cards.push(o.card);
    expect(cards).toContain('offer_identity');
  });
});
