import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { SCRIPT } from '../src/content/script';
import { SITUATIONS, SITUATION_BY_ID } from '../src/content/situations';
import { endSortie, sortieDef } from '../src/sim/journey';
import { HUB_PICKS, journeyAtHub, type HubPick } from '../src/sim/skip';
import { World } from '../src/sim/world';

// A hub's jobs as she flies round it (sim/world.ts: its own, one at each place, the rest by radio). A yes always starts the job she
// was offered, whatever she did first: until 25 December 2026 a place's job could take the running one's stage and leave its call on the desk,
// and a yes to it did nothing (Nothing to Declare, The Warm Object, Run the Needle; the Drift's walk and Brook's chase, if a job was on).

const NO = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' } as const;

/** The situations a card is the call of. */
const JOBS_OF = new Map<string, string[]>();
for (const s of SITUATIONS) for (const c of [s.card, ...(s.also ?? [])]) if (c) JOBS_OF.set(c, [...(JOBS_OF.get(c) ?? []), s.id]);

interface Offer { t: number; card: string; stage?: string; started: boolean; onJob: boolean }
interface Call { t: number; card: string; stage?: string }

/** Fly a hub's places in this order, 20 s at each and round again until `secs`, saying yes to every job and the first thing to every other card. */
function errands(pick: HubPick, order: 'near' | 'far', secs: number, say: Record<string, string> = {}, done: (calls: Call[]) => boolean = () => false): { w: World; offers: Offer[]; calls: Call[] } {
  const j = journeyAtHub(7, undefined, pick);
  j.status = 'sortie';
  const w = new World(11, { mode: 'breakout', sortie: { ...sortieDef(j), pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, blockade: false, thren: 0, calloway: Infinity }, carry: j.carry });
  const offers: Offer[] = [], calls: Call[] = [], b = w.bk!;
  const spots = [...(b.port ? [b.port] : []), ...(b.areas ?? [])].map((p) => ({ x: p.x + 60, z: p.z + 60 }));
  if (order === 'far') spots.reverse();
  let ended = 0;
  for (let n = 0; w.runTime < secs && !done(calls); n++) for (let i = 0, p = spots[n % spots.length]!; i < 20 / STEP; i++) {
    w.ship.x = p.x; w.ship.z = p.z; w.ship.vx = w.ship.vz = 0; w.ship.invuln = 99;
    // (whoever she flew past at the dock has come out to her: heard, and on)
    if (w.phase === 'meet') w.berthSeen(w.berthDue()!.id);
    const open = w.comms ?? w.call;
    if (open) {
      const jobs = JOBS_OF.get(open.def.id), yes = jobs?.flatMap((id) => SITUATION_BY_ID[id]!.accept ?? []).find((c) => open.choices.some((x) => x.id === c && x.ok));
      const o: Offer = { t: w.runTime, card: open.def.id, onJob: !!w.stage?.taken && !w.stage.result, stage: w.stage?.def.id, started: false };
      if (jobs) calls.push({ t: o.t, card: o.card, stage: o.stage });
      w.answer(say[open.def.id] ?? yes ?? open.choices.find((x) => x.ok)!.id);
      if (jobs && yes && !say[open.def.id]) {
        for (let k = 0; k < 0.5 / STEP && !o.started; k++) { w.ship.invuln = 99; w.step(STEP, NO); o.started = !!w.stage?.taken && jobs.includes(w.stage.def.id); }
        offers.push(o);
        ended = w.runTime + 6;
      }
    }
    // (done for her after six seconds: what matters here is that it began)
    if (w.stage?.taken && !w.stage.result && w.runTime > ended) (w.stage as unknown as { finish(x: World, r: string): void }).finish(w, 'won');
    w.step(STEP, NO);
  }
  return { w, offers, calls };
}

describe('a hub’s jobs', () => {
  for (const pick of HUB_PICKS) it(`start when she says yes, whichever way round she flies ${pick}`, () => {
    let met = 0;
    for (const order of ['near', 'far'] as const) {
      const { offers } = errands(pick, order, pick === 'last' ? 200 : 120);
      met += offers.length;
      for (const o of offers) {
        // on a job already, the next one's call never comes (a story scene's card may: it waits its turn, tests/driftwalk.test.ts)
        if (o.onJob) continue;
        expect(o.started, `${order}: ${o.card} (stage ${o.stage}, ${o.t.toFixed(0)} s)`).toBe(true);
      }
      const calls = offers.filter((o) => SITUATION_BY_ID[JOBS_OF.get(o.card)![0]!]!.hail >= 0);
      expect(calls.filter((o) => o.onJob).map((o) => o.card), order).toEqual([]);
      // and never two in one breath
      for (let k = 1; k < calls.length; k++) expect(calls[k]!.t - calls[k - 1]!.t, `${order}: ${calls[k]!.card} after ${calls[k - 1]!.card}`).toBeGreaterThan(12);
    }
    // (the Last Toll has no job of its own since 1 January 2027: the quiet before the last gate)
    if (pick !== 'last') expect(met).toBeGreaterThan(0);
  }, 30_000);

  // Room between the jobs is no good if the last ones never come: at Lantern Mile two of the five were never heard, and Palecairn's job kept
  // Hollowforge's waiting for ever if she took Echo and not Sable (26 December 2026)
  for (const pick of HUB_PICKS) it(`all ring in the end, with room between them, at ${pick}`, () => {
    const j = journeyAtHub(7, undefined, pick), def = sortieDef(j);
    const all = [def.situation, def.arrivalJob?.sit, ...(def.laterJobs ?? []).map((o) => o.sit), ...Object.values(def.areaJobs ?? {}).map((o) => o.sit)]
      .filter((id): id is string => !!id && !!SITUATION_BY_ID[id]!.card && SITUATION_BY_ID[id]!.hail >= 0 && !SITUATION_BY_ID[id]!.needs);
    // (a place or two each since the strangers' errands left the road, 1 January 2027; none at the Last Toll)
    if (pick === 'last') { expect(all).toEqual([]); return; }
    expect(all.length).toBeGreaterThan(0);
    const left = (calls: Call[]) => all.filter((id) => !calls.some((c) => c.stage === id));
    const { calls } = errands(pick, 'near', 900, {}, (c) => !left(c).length);
    expect(left(calls), calls.map((c) => `${c.stage} ${c.t.toFixed(0)}`).join(', ')).toEqual([]);
  }, 60_000);

  // Hester asked for help with a beacon Juno had just shot down, and said she was staying to fight for a rig that was safe: each had a line on
  // arrival besides her call, and it waited on the radio until the job was over (2 January 2027)
  it('wait for her after a wreck, when the call never got through', () => {
    for (const rung of [false, true]) {
      const j = journeyAtHub(7, undefined, 'kessel');
      j.status = 'sortie';
      const w = new World(11, { mode: 'breakout', sortie: { ...sortieDef(j), pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, blockade: false, thren: 0, calloway: Infinity }, carry: j.carry });
      const a = w.bk!.areas!.find((x) => x.script === 'm_gannet')!;
      const there = () => w.stage?.def.id === 'missing_shift' && w.stage.offered && (!rung || w.stage.rangAt !== null);
      for (let i = 0; i < 40 / STEP && !there(); i++) {
        w.ship.x = a.x + 60; w.ship.z = a.z + 60; w.ship.vx = w.ship.vz = 0; w.ship.invuln = 99;
        if (w.phase === 'meet') w.berthSeen(w.berthDue()!.id);
        w.step(STEP, NO);
      }
      expect(there(), 'the miners’ call is on its way').toBe(true);
      expect(!!w.call).toBe(rung);
      endSortie(j, w.result());
      // (heard and left is an answer: that one does not come back)
      expect(!!sortieDef(j).areaJobs?.m_gannet, rung ? 'heard' : 'never heard').toBe(!rung);
    }
  });

  it('open their place by themselves: nobody there says it again on the radio', () => {
    const twice: string[] = [];
    for (const pick of HUB_PICKS) for (const place of Object.keys(sortieDef(journeyAtHub(7, undefined, pick)).areaJobs ?? {})) {
      twice.push(...SCRIPT.filter((r) => r.stop === place && 'radio' in r.do && (r.on.on === 'arrive' || r.on.on === 'free')).map((r) => r.id));
    }
    expect(twice).toEqual([]);
  });

  // (two calls in three used to come after the gate had opened, with the system's story told and the goal already the way out: 1 January 2027)
  for (const pick of HUB_PICKS) it(`never ring once the gate is open, at ${pick}`, () => {
    const j = journeyAtHub(7, undefined, pick);
    j.status = 'sortie';
    const def = { ...sortieDef(j), pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, blockade: false, thren: 0, calloway: Infinity } as const;
    // (the Sentinel last, as she would: its step is the one that opens the gate)
    j.carry.flags.push(...def.hub!.needs.map((n) => n.flags[0]!));
    const w = new World(11, { mode: 'breakout', sortie: def, carry: j.carry });
    const b = w.bk!, rang: string[] = [];
    for (let i = 0; i < 240 / STEP; i++) {
      // out in the open, between the dock and the gate, where the radio used to find her
      w.ship.x = (b.lane.x * i * STEP) / 300; w.ship.z = (b.lane.z * i * STEP) / 300 + 300; w.ship.vx = w.ship.vz = 0; w.ship.invuln = 99;
      const open = w.comms ?? w.call;
      if (open) { if (JOBS_OF.has(open.def.id) && SITUATION_BY_ID[JOBS_OF.get(open.def.id)![0]!]!.hail >= 0) rang.push(open.def.id); w.answer(open.choices.find((x) => x.ok)!.id); }
      w.step(STEP, NO);
    }
    expect(rang).toEqual([]);
  }, 30_000);

  it('count the wait for the next one from her answer, when the job is over with it', () => {
    // she warns Brannock, which ends that job at once (the payroll's barges left the road with their job, 1 January 2027)
    const { calls } = errands('kessel', 'near', 600, { sc_wanted: 'warn' });
    const k = calls.findIndex((c) => c.card === 'sc_wanted');
    expect(k).toBeGreaterThan(-1);
    expect(calls[k + 1]!.t - calls[k]!.t).toBeGreaterThan(14);
  }, 30_000);
});
