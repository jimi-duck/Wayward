import { beforeEach, describe, expect, it } from 'vitest';
import { GATES, LEGS } from '../src/content/road';
import { ADAS_MEMORIES, memoryAt } from '../src/content/memories';
import { MISSIONS } from '../src/content/missions';
import { BERTHS } from '../src/content/berths';
import { SCRIPT } from '../src/content/script';
import { CARD_BY_ID, choiceView, feeFor, type Ctx as CardCtx } from '../src/sim/comms';
import { owed } from '../src/sim/contract';
import { ENDINGS, ENDING_BY_ID, OREN_BOOK, OREN_LINES, SAM_LINES } from '../src/content/endings';
import type { SortieResult } from '../src/sim/breakout';
import { jumps, regionOf, type Chart } from '../src/sim/chart';
import { authoredEnd, choices, epilogue } from '../src/sim/endings';
import { derive } from '../src/sim/evidence';
import { endSortie, gateCheck, newJourney, options, patrolWaits, plot, sortieDef, VERSION, type Journey } from '../src/sim/journey';
import { legOf, roadRegion, scriptKey, stopAt } from '../src/sim/road';
import { Script, type Ctx, type Output, type Row } from '../src/sim/script';
import { ACCOUNT_DEBT, count, debtLeft } from '../src/sim/threads';
import { newRun } from '../src/sim/run';
import { migrate } from '../src/meta/save';
import { finaleCard } from '../src/sim/calloway';
import { newDossier } from '../src/sim/calloway';
import type { Busy } from '../src/sim/desk';

// The narrative overhaul (docs/overhaul/): the authored road from Cerro to the Threshold, its main beats, the four threads,
// the Tollgate's three proofs and the four endings.

const mem = new Map<string, string>();
Object.assign(globalThis, { localStorage: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) } });

const stops = (c: Chart, leg: number) =>
  c.systems.filter((s) => regionOf(s) === leg && s.kind !== 'home' && s.kind !== 'gate' && s.kind !== 'edge').sort((a, b) => a.col - b.col);

describe('the road', () => {
  it('lays every leg out as its authored stops, one a column, on every seed', () => {
    for (const seed of [1, 2, 3, 7, 11]) {
      const j = newJourney(seed, false, 'road');
      LEGS.forEach((leg, i) => {
        expect(roadRegion(j.chart, i), `seed ${seed} leg ${i}`).toBe(true);
        stops(j.chart, i).forEach((s, k) => { if (leg[k]!.name) expect(s.name).toBe(leg[k]!.name); });
        expect(stops(j.chart, i)).toHaveLength(leg.length);
        for (const s of stops(j.chart, i)) expect(stopAt(j.chart, s)?.script).toBe(scriptKey(j.chart, s));
      });
    }
  });

  it('gives every stop and every gate rows of its own, with real cards and unique ids', () => {
    const ids = new Set(SCRIPT.map((r) => r.id));
    expect(ids.size).toBe(SCRIPT.length);
    const keys = new Set(SCRIPT.map((r) => r.stop));
    for (const r of LEGS.slice(1).flat()) expect(keys.has(r.script), r.script).toBe(true);
    for (const g of GATES.filter((x) => x.script !== 'threshold')) expect(keys.has(g.script), g.script).toBe(true);
    for (const r of SCRIPT) if ('card' in r.do) expect(CARD_BY_ID[r.do.card], r.id).toBeDefined();
  });

  it('has one or two main cards a stop past the Narrows, and a handshake and a memory of Ada’s at every small system', () => {
    // (a card in two versions, one of them for a Governor who has read the order, is one: story_calloway_toll)
    const mainCards = new Map<string, Set<string>>();
    for (const r of SCRIPT) if (r.main && 'card' in r.do && LEGS.slice(1).flat().some((s) => s.script === r.stop)) mainCards.set(r.stop, (mainCards.get(r.stop) ?? new Set()).add(r.do.card.replace(/_turned$/, '')));
    for (const [stop, cards] of mainCards) expect(cards.size, stop).toBeLessThanOrEqual(2);
    for (const [gate, note] of [['rift', 2], ['scrapgate', 3], ['slowdoor', 4], ['breaker', 5], ['tollgate', 6], ['seam', 7]] as const) {
      expect(SCRIPT.some((r) => r.stop === gate && (r.wall ?? ('wall' in r.do ? r.do.wall : '')) === `relay_${gate}`), gate).toBe(true);
      expect(memoryAt(gate)?.n, gate).toBe(note);
      // (read on the page between two systems; only the Seam's opens in flight, because Sam rings after it)
      expect(SCRIPT.some((r) => r.stop === gate && 'card' in r.do && r.do.card === `warden_note_${note}`), gate).toBe(gate === 'seam');
    }
  });

  it('sends each gate its own card, and none where the journey earned a clear one', () => {
    expect(gateCheck('narrows', [])).toBeNull();
    expect(gateCheck('rift', [])).toBe('rift_checkpoint');
    // the Scrapgate has a patrol and no card (sim/standoff.ts), unless Val was paid to forget the heading, or her channel was jammed
    expect(gateCheck('scrapgate', [])).toBeNull();
    for (const [flags, waits] of [[[], true], [['vell_betrayed'], true], [['vell_betrayed', 'vell_paid'], false], [['vell_exposed'], false]] as const) expect(patrolWaits('scrapgate', flags), flags.join()).toBe(waits);
    for (const other of ['narrows', 'rift', 'breaker', 'tollgate']) expect(patrolWaits(other, []), other).toBe(false);
    expect(gateCheck('breaker', [])).toBe('breaker_lockdown');
    expect(gateCheck('breaker', ['strike_held'])).toBeNull();
    expect(gateCheck('tollgate', [])).toBe('story_tollgate');
  });

  it('makes no Calloway offer of its own on a road leg: the scripts make them', () => {
    const j = newJourney(5, false, 'road');
    const wake = stops(j.chart, 1)[0]!;
    j.at = wake.id;
    j.trail.push(wake.id);
    expect(legOf(j.chart, wake)).toBe(1);
    expect(sortieDef(j).nemesis.offer).toBeNull();
  });
});

describe('the reveals', () => {
  /** Where on the road a card first plays: its stop's place, legs and gates in order. */
  const order = LEGS.flatMap((leg, i) => [...leg.map((r) => r.script), GATES[i]!.script]);
  const at = (def: string) => {
    const r = SCRIPT.find((x) => 'card' in x.do && x.do.card === def);
    expect(r, def).toBeDefined();
    return order.indexOf(r!.stop);
  };

  it('keeps Ada’s memories one to seven at the gates, in order', () => {
    expect(ADAS_MEMORIES.map((m) => m.n)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    const pos = ADAS_MEMORIES.map((m) => order.indexOf(m.stop as (typeof order)[number]));
    for (const p of pos) expect(p).toBeGreaterThanOrEqual(0);
    expect([...pos].sort((a, b) => a - b)).toEqual(pos);
  });
  // (the recorder and the work order are handed over at the dock since 1 January 2027: content/berths.ts)
  it('reveals the Severance in order: the recorder, the work order, the room, the implant', () => {
    const berth = (id: string) => order.indexOf(BERTHS.find((b) => b.id === id)!.stop);
    const pos = [berth('belt_dov'), berth('yards_anand'), at('story_witnesses'), at('story_implant')];
    for (const p of pos) expect(p).toBeGreaterThanOrEqual(0);
    expect([...pos].sort((a, b) => a - b)).toEqual(pos);
  });
  // (on every screen at Ninehaven and the Seam too, until 1 January 2027: one proper meeting, at its own dock)
  it('has the Voice meet her once, at Hollowforge, before Ada’s plan', () => {
    const met = [...BERTHS.filter((b) => b.cast.includes('The Voice')).map((b) => b.stop), ...SCRIPT.filter((r) => ('card' in r.do && r.do.card === 'story_voice') || ('radio' in r.do && r.do.radio.from.startsWith('The Voice'))).map((r) => r.stop)];
    expect(met).toEqual(['h_forge']);
    expect(order.indexOf('h_forge')).toBeLessThan(at('warden_note_7'));
  });
});

// ── the queue: main beats hold the gate, a release carries them, nothing is dropped or played twice ──

const card = (id: string, stop: string, on: Row['on'], def: string, extra: Partial<Row> = {}): Row => ({ id, stop, on, do: { card: def }, ...extra });
const ctx = (over: Partial<Ctx> = {}): Ctx => ({ t: 10, arrived: 0, busy: 'free' as Busy, free: true, slow: true, tank: 0, pursuit: Infinity, dist: () => Infinity, flags: new Set<string>(), cardDone: () => true, ...over });
const cards = (o: Output[]) => o.flatMap((x) => ('card' in x ? [x.card] : []));

describe('main beats', () => {
  it('owe the gate a beat whose chain has not started yet', () => {
    const rows: Row[] = [
      { id: 'n', stop: 's', on: { on: 'free', after: 30 }, do: { notice: { tone: 'teal', headline: 'x' } } },
      card('c', 's', { on: 'after', row: 'n' }, 'warden_note_2', { main: true }),
    ];
    const s = new Script(rows, 's', new Set());
    expect(s.owed(new Set()).any).toBe(true);
  });

  it('hold for a handshake with no clock, and say so', () => {
    const s = new Script([card('h', 's', { on: 'near', site: 'relay', within: 200 }, 'warden_note_2', { main: true })], 's', new Set());
    expect(s.owed(new Set())).toEqual({ any: true, handshake: true });
  });

  it('carry a released beat to the next stop, play it first there, and never again', () => {
    const rows: Row[] = [card('m', 's1', { on: 'flag', flag: 'never' }, 'warden_note_2', { main: true }), card('m2', 's1', { on: 'free', after: 9999 }, 'warden_note_3', { main: true })];
    const seen = new Set<string>();
    const first = new Script(rows, 's1', seen);
    expect(first.release(new Set())).toEqual(['m2']);
    expect(first.owed(new Set()).any).toBe(false);
    const carried = first.pending();
    expect(carried).toEqual(['m2']);
    const next = new Script(rows, 's2', seen, JSON.parse(JSON.stringify(carried)));
    expect(cards(next.step(ctx()))).toEqual(['warden_note_3']);
    next.step(ctx({ t: 20 }));
    expect(seen.has('m2')).toBe(true);
    const again = new Script(rows, 's1', seen);
    expect(cards(again.step(ctx({ t: 99999 })))).toEqual([]);
  });

  it('keep a card waiting out across a save: it is pending until answered', () => {
    const rows: Row[] = [card('a', 's', { on: 'arrive' }, 'warden_note_2', { main: true })];
    const seen = new Set<string>();
    const s = new Script(rows, 's', seen);
    expect(cards(s.step(ctx()))).toEqual(['warden_note_2']);
    s.step(ctx({ t: 11, cardDone: () => false }));
    expect(s.owed(new Set()).any).toBe(true);
    const saved = s.pending();
    expect(saved).toEqual(['a']);
    const loaded = new Script(rows, 's', new Set(seen), saved);
    expect(cards(loaded.step(ctx()))).toEqual(['warden_note_2']);
  });
});

// ── the threads, the debt and the proofs, read off the flags ──

describe('the threads', () => {
  // (the strangers' errands left the road on 1 January 2027, and the tanker and the payroll that took Hester's count down with them)
  it('count a won job, not one settled aside, and a favour that made her a friend', () => {
    // a job that is no thread's (the hauler) is no step; a thread's job settled aside (the shift reported) is none either
    const f = ['job_pirate_toll_won', 'job_missing_shift_won', 'job_last_shift_won', 'job_long_walk_won'];
    expect(count(f, 'crews')).toBe(3);
    expect(count([...f, 'job_missing_shift_tell'], 'crews')).toBe(2);
    // Brook's crate is the Quiet Line's first step, Dov's recorder the Survey's: each counts once it made her a friend
    expect(count(['crate_over'], 'line')).toBe(0);
    expect(count(['crate_over', 'friend_ilse', 'job_the_witness_won'], 'line')).toBe(2);
    expect(count(['friend_dov'], 'survey')).toBe(1);
  });

  it('take the debt down from the breach bill, 800, to nothing at the second', () => {
    expect(ACCOUNT_DEBT).toBe(owed());
    expect(debtLeft([])).toBe(800);
    expect(debtLeft(['job_wanted_won'])).toBe(400);
    expect(debtLeft(['job_wanted_won', 'job_wanted_warn'])).toBe(800);
    expect(debtLeft(['job_wanted_won', 'job_recovery_order_won'])).toBe(0);
    // the tug's "Pay the balance" asks exactly what is left, in Cyrite
    const tug = CARD_BY_ID.sc_recovery!;
    const fee = (f: string[]) => feeFor(tug, { heat: 0, flags: new Set(f) } as unknown as CardCtx);
    expect(fee([])).toBe(800);
    expect(fee(['thread_account_1'])).toBe(400);
  });

  it('keep their step flags in step with the flags, every time', () => {
    const f = new Set(['friend_ilse', 'job_the_witness_won', 'job_pirate_toll_won', 'relay_narrows', 'relay_rift']);
    derive(f);
    expect([...f]).toEqual(expect.arrayContaining(['thread_line_1', 'thread_line_2', 'thread_crews_1', 'relays_2']));
    expect(f.has('thread_line_3')).toBe(false);
    f.delete('job_the_witness_won');
    derive(f);
    expect(f.has('thread_line_2')).toBe(false);
    expect(f.has('thread_line_1')).toBe(true);
  });

  it('show a chip on every spine job, and none on a standalone one unless it costs a thread', () => {
    for (const id of ['sc_declare', 'sc_witness', 'sc_prefect', 'sc_toll', 'sc_missing', 'sc_shift', 'sc_kill_zone', 'sc_wreck', 'sc_wire', 'sc_ring', 'sc_wanted', 'sc_tanker', 'sc_recovery'])
      expect(CARD_BY_ID[id]!.thread, id).toBeDefined();
    for (const id of ['sc_follow', 'sc_lifeboat', 'sc_distance', 'sc_filter', 'sc_ransom', 'sc_dead_drop', 'sc_long_walk', 'sc_finders', 'sc_dark', 'sc_bend', 'sc_cradle', 'sc_needle', 'sc_bait', 'sc_hole', 'sc_sable'])
      expect(CARD_BY_ID[id]!.thread, id).toBeUndefined();
  });
});

describe('the Tollgate’s three proofs', () => {
  const tollCtx = (flags: string[]) => ({ levels: {}, plates: 4, flags: new Set(flags), cyrite: 60, fuel: 10, need: 5, supplies: 5, heat: 0, standing: {}, fitted: new Set<string>(), notice: {} }) as never;
  const ok = (flags: string[]) => {
    const f = new Set(flags);
    derive(f);
    const def = CARD_BY_ID.story_tollgate!;
    return choiceView(def.choices.find((c) => c.id === 'sign')!, def, tollCtx([...f]), 0).ok;
  };

  it('opens the signature by either route to each proof', () => {
    expect(ok([])).toBe(false);
    expect(ok(['clue_sig_reach', 'clue_sig_yards', 'clue_sig_ports'])).toBe(true);
    expect(ok(['frag_order', 'clue_sig_serial', 'forty_known'])).toBe(true);
    expect(ok(['frag_order', 'clue_sig_serial'])).toBe(false);
  });

  // (both steps since 1 January 2027: Brook's crate and the witness; it was three, two of them errands that left the road)
  it('offers the Quiet Line’s answer only with both steps of it, and drops the field whatever she picks', () => {
    const def = CARD_BY_ID.story_tollgate!;
    const line = def.choices.find((c) => c.id === 'line')!;
    expect(line.show).toEqual({ flag: 'thread_line_2' });
    for (const c of def.choices) expect([c.win.flag].flat(), c.id).toContain('field_dropped');
  });
});

// ── the four endings ──

function result(j: Journey, c: Partial<Journey['carry']> = {}): SortieResult {
  const r = newRun(1);
  r.escaped = true;
  return { ended: 'jumped', time: 60, carry: { ...j.carry, plates: 3, supplies: 30, cyrite: 20, ...c }, run: r, calloway: false, callowayBeaten: false, huntDelay: 0, stall: 0, captain: null, notice: {} };
}

/** Down the road to the Threshold, with the carry changed by `c` on the way. */
function toThreshold(c: Partial<Journey['carry']> = {}, seed = 7): Journey {
  const j = newJourney(seed, false, 'road');
  endSortie(j, result(j, c));
  let guard = 0;
  while (j.status === 'chart' && guard++ < 80) {
    const o = options(j).sort((a, b) => jumps(j.chart, a.to.id, j.chart.edge) - jumps(j.chart, b.to.id, j.chart.edge))[0]!;
    plot(j, o.to.id);
    endSortie(j, result(j, c));
  }
  return j;
}

describe('the chases', () => {
  it('hunts one stop a leg or more, never a breather, and keeps named captains away from it', async () => {
    const { LEG_CHASES } = await import('../src/content/road');
    const { chaseAt } = await import('../src/sim/journey');
    LEGS.forEach((leg, i) => {
      const hunted = leg.filter((s) => LEG_CHASES[s.script]);
      expect(hunted.length, `leg ${i}`).toBeGreaterThanOrEqual(1);
      for (const s of hunted) expect(s.quiet, s.script).toBeFalsy();
    });
    // a sneak past a patrol cannot be flown with a chase on top of it
    for (const s of LEGS.flat()) if (LEG_CHASES[s.script] && s.job) expect(MISSIONS.find((m) => m.id === s.job)?.goal.kind, s.script).not.toBe('sneak');
    expect(chaseAt('b_kiln', ['vell_paid'])).toBeNull();
    expect(chaseAt('m_gannet', [])).not.toBeNull();
    const j = newJourney(7, false, 'road');
    endSortie(j, result(j));
    let guard = 0, seen = 0;
    while (j.status === 'chart' && guard++ < 90) {
      plot(j, options(j)[0]!.to.id);
      const def = sortieDef(j);
      if (def.script && LEG_CHASES[def.script]) { seen++; expect(def.notice.captain, def.script).toBeNull(); expect(def.ahead).toEqual(LEG_CHASES[def.script]!.who); expect(def.spool).toBeGreaterThan(5); }
      endSortie(j, result(j));
    }
    expect(seen).toBe(Object.keys(LEG_CHASES).length);
  });
});

describe('the road never skips a stop', () => {
  beforeEach(() => mem.clear());

  it('pays a lane-bending place as a find, and never takes a lane past a stop', () => {
    for (const seed of [5000, 5017, 7]) {
      const j = newJourney(seed, false, 'road');
      // every place on the road bends a lane, and an old save carries a lane that skips a stop
      for (const id of Object.keys(j.chart.places)) j.chart.places[id]!.reward = 'shortcut';
      const played: string[] = [];
      endSortie(j, result(j));
      let guard = 0;
      while (j.status === 'chart' && guard++ < 90) {
        const o = options(j);
        expect(o.length, `seed ${seed} at ${j.at}`).toBe(1);
        plot(j, o[0]!.to.id);
        const key = sortieDef(j).script;
        if (key) played.push(key);
        endSortie(j, { ...result(j), place: true });
      }
      const want = LEGS.slice(1).flat().map((r) => r.script);
      for (const k of want) expect(played, `seed ${seed}`).toContain(k);
    }
  });
});

const open = (j: Journey) => choices(j).filter((c) => c.open).map((c) => c.def.id);

describe('the endings on the road', () => {
  beforeEach(() => mem.clear());

  it('reaches the Threshold down the authored road', () => {
    const j = toThreshold();
    expect(j.status).toBe('over');
    expect(j.end).toBe('through');
    expect(authoredEnd(j)).toBe(true);
  });

  it('says where Sam ended up in every ending: freed at the Threshold, or still held (owner, 19 December 2026)', () => {
    for (const e of ENDINGS) {
      expect(epilogue(toThreshold({ flags: ['sam_taken'] }), e.id)).toContain(SAM_LINES[1]!.text);
      const freed = epilogue(toThreshold({ flags: ['sam_taken', 'sam_freed'] }), e.id);
      expect(freed).toContain(SAM_LINES[0]!.text);
      expect(freed).not.toContain(SAM_LINES[1]!.text);
      expect(epilogue(toThreshold(), e.id).some((l) => l.includes('Sam Okoro'))).toBe(false);
    }
  });

  it('opens each of the four by what the road built', () => {
    expect(open(toThreshold())).toEqual(['vanish']);
    expect(open(toThreshold({ flags: ['voice_read'] }))).toContain('broadcast');
    expect(open(toThreshold({ flags: ['pact_holdfast', 'pact_drift'] }))).toContain('unite');
    expect(open(toThreshold({ flags: ['calloway_turned'] }))).toContain('trade');
  });

  it('reads each ending as the road’s: an opener, one line a slot at most (the Charter’s among them), Oren’s answer, and the close', () => {
    const j = toThreshold({ flags: ['voice_read', 'field_line', 'copy_warden', 'oren_truth'] });
    const lines = epilogue(j, 'broadcast');
    const r = ENDING_BY_ID.broadcast.road;
    expect(lines[0]).toBe(r.open);
    expect(lines.at(-1)).toBe(r.close);
    // (Ilse's Quiet Line since 1 January 2027: Quill left the road with the Needle)
    expect(lines).toContain('It doesn’t go out on just one ship. Ilse and a hundred others race copies into the core.');
    expect(lines).toContain('You said it was for the truth. Oren writes that down.');
    expect(lines).toContain(r.lines.find((l) => l.slot === 'charter')!.text);
    expect(lines.length).toBeLessThanOrEqual(7);
    for (const e of ENDINGS) {
      expect(epilogue(toThreshold(), e.id)[0]).toBe(e.road.open);
      expect(epilogue(toThreshold(), e.id).at(-1)).toBe(e.road.close);
    }
  });

  it('reads all three of her answers back out of Oren’s book, in every ending', () => {
    // (one journey, flown once: forty-eight of them took the whole of the test's five seconds on a slow machine)
    const j = toThreshold(), before = [...j.carry.flags];
    for (const e of ENDINGS) {
      for (const who of OREN_BOOK.who) for (const cost of OREN_BOOK.cost) for (const why of OREN_BOOK.why) {
        j.carry.flags = [...before, who.flag, cost.flag, why.flag];
        const lines = epilogue(j, e.id), page = lines.filter((l) => l.includes('Oren’s book'));
        expect(page, `${e.id} ${who.flag} ${cost.flag} ${why.flag}`).toEqual([`There’s a page for you in Oren’s book, out at the Last Toll. ‘${who.text} ${cost.text} ${why.text}’`]);
        // (and not his last question's own line as well)
        for (const o of OREN_LINES) expect(lines).not.toContain(o.text);
      }
    }
  });

  it('gives ADA-1 one line before the close, by what Juno said to her at the Seam (sentient-ship plan)', () => {
    for (const e of ENDINGS) {
      for (const f of ['implant_kept', 'implant_rewritten', 'implant_burned']) {
        const lines = epilogue(toThreshold({ flags: [f] }), e.id);
        const core = e.road.lines.find((l) => l.slot === 'core' && l.if?.flags?.includes(f))!;
        expect(core, `${e.id} ${f}`).toBeDefined();
        expect(lines.at(-2), `${e.id} ${f}`).toBe(core.text);
      }
    }
  });

  it('keeps the old epilogues off the road', () => {
    const j = newJourney(7);
    expect(authoredEnd(j)).toBe(false);
  });
});

describe('Calloway at the Threshold', () => {
  it('says what she wants, then the two things on the road that matter most to her', () => {
    const c = finaleCard(newDossier(), { caught: 1, beaten: 0 }, ['sig_used', 'field_dropped', 'noor_met', 'seam_key_given']);
    const [wants, past] = c.text.split('\n');
    expect(wants).toMatch(/The last gate’s behind me\. Switch your engines off\.”$/);
    expect(past).toContain('Five years. That’s all my father signed for.');
    expect(past).toContain('every full hold home');
    expect(past).not.toContain('a machine that can’t say no');
  });
});

describe('a road save from before the whole road', () => {
  /** A road journey in the Reach whose legs past the Narrows were dealt, not authored (as a v21 save has them). */
  const oldSave = (at: number) => {
    const j = newJourney(7, false, 'road');
    const reach = stops(j.chart, 0);
    j.trail = [j.chart.home, ...reach.slice(0, at + 1).map((s) => s.id)];
    j.at = reach[at]!.id;
    j.dest = null;
    const o = JSON.parse(JSON.stringify(j)) as Journey;
    o.version = 21;
    o.chart.systems.filter((s) => regionOf(s) >= 1 && s.kind !== 'gate' && s.kind !== 'edge').forEach((s, i) => { s.name = `Dealt ${i}`; });
    o.chart.visited = [...j.trail];
    return o;
  };

  it('gets the authored road ahead while it is still in the Reach, and keeps what it knows', () => {
    const o = oldSave(3);
    expect(roadRegion(o.chart, 1)).toBe(false);
    const back = migrate(o)!;
    expect(back.version).toBe(VERSION);
    for (let i = 0; i < LEGS.length; i++) expect(roadRegion(back.chart, i), `leg ${i}`).toBe(true);
    expect(back.at).toBe(o.at);
    expect(back.chart.visited).toEqual(o.chart.visited);
  });

  it('keeps the legs it was dealt once past the Narrows', () => {
    const o = oldSave(3);
    const far = o.chart.systems.find((s) => regionOf(s) === 1 && s.kind !== 'gate')!;
    o.trail.push(far.id);
    o.at = far.id;
    const back = migrate(o)!;
    expect(roadRegion(back.chart, 1)).toBe(false);
    expect(back.chart.systems.find((s) => s.id === far.id)!.name).toBe(far.name);
  });
});
