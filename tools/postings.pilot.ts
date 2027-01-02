import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { ROAD_POSTINGS } from '../src/content/postings';
import { startExpanse } from '../src/sim/expanse';
import { newJourney, sortieDef, type Journey } from '../src/sim/journey';
import { HUB_PICKS, journeyAtHub } from '../src/sim/skip';
import { World } from '../src/sim/world';
import { flySteps, shop, type Strategy } from './pilot';

// ── the board's jobs, flown ───────────────────────────────────────────────
// `npm run pilot:postings` takes each job off its board at the dock, flies to
// it and plays it, POSTINGS_RUNS times each on fixed seeds, and writes
// docs/BALANCE-POSTINGS.md: how often it is won, how long it takes from the
// dock, what it pays, and what it costs in plates. The ship has as many parts
// as a journey has bought by then (docs/BALANCE-UPGRADES.md). POSTINGS_ONLY=id,id
// flies only those.

const RUNS = Number(process.env.POSTINGS_RUNS ?? 6);
const ONLY = (process.env.POSTINGS_ONLY ?? '').split(',').filter(Boolean);
const WHERE = process.env.POSTINGS_WHERE ?? 'both';
const OUT = process.env.POSTINGS_OUT ?? 'docs/BALANCE-POSTINGS.md';
const STRAT: Strategy = { kind: 'focus', branch: 'torpedo', second: 'defence' };
/** Seconds after she leaves the dock that a flight is given up on. */
const LONG = 420;
/** Parts bought by the time she docks there, and by the end of the story. */
const PARTS: Record<string, number> = { halden: 3, m_kessel: 7, b_kessler: 11, d_lantern: 15, y_nine: 16 };
const PARTS_LATE = 28;

/** Fit her out at the dock: `n` parts, the way the pilot buys them. */
function fitOut(w: World, n: number): void {
  for (let k = 0; k < 40 && w.refit < n; k++) { w.cyrite = 60 + 12 * w.refit; shop(w, STRAT, () => 0.5); w.phase = 'dock'; }
  w.cyrite = 60; w.plates = w.stats.maxPlates; w.supplies = Math.max(w.supplies, 8);
}

interface Flight { end: 'won' | 'lost' | 'wrecked' | 'never'; there: number; secs: number; pay: number; plates: number; why: string }

/** Cast off from the dock at `at` with the job taken, and fly until it is over. */
function flight(w: World, seed: number, id: string, dock: string, parts: number): Flight {
  const b = w.bk!, port = (b.hubs ?? [b.port!]).find((h) => h.name === dock)!;
  b.port = port;
  w.ship.x = port.x; w.ship.z = port.z;
  w.docked = true; w.phase = 'dock';
  fitOut(w, parts);
  if (!w.jobBoard.take(w, id)) throw new Error(`${id} is not up at ${dock}`);
  w.undock();
  const out: Flight = { end: 'never', there: 0, secs: 0, pay: 0, plates: 0, why: '' };
  const lost = w.run.platesLost;
  const fly = flySteps(w, seed, STRAT, { breakout: true, maxTime: LONG, policy: 'take', chase: true, noShop: true, watch: (_, evs) => {
    if (!out.there && w.jobBoard.on(w)) out.there = w.runTime;
    for (const e of evs) if (e.type === 'jobEnd' && e.id === id) { out.end = e.ok ? 'won' : 'lost'; out.pay = e.ok ? e.cyrite : 0; out.why = e.text; }
  } });
  while (!fly.next().done) if (out.end !== 'never') break;
  if (out.end === 'never' && !w.alive) out.end = 'wrecked';
  out.secs = w.runTime;
  out.plates = w.run.platesLost - lost;
  return out;
}

const mean = (a: number[]): number => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const row = (where: string, name: string, away: number, f: Flight[]): string => {
  const n = (e: Flight['end']): number => f.filter((x) => x.end === e).length, won = f.filter((x) => x.end === 'won');
  const not = [n('lost') && `${n('lost')} lost`, n('wrecked') && `${n('wrecked')} wrecked`, n('never') && `${n('never')} never ended`].filter(Boolean).join(', ') || '—';
  return `| ${where} | ${name} | ${(away / 100).toFixed(1)} km | ${n('won')}/${f.length} | ${not} | ${Math.round(mean(f.map((x) => x.there)))} s | ${won.length ? `${Math.round(mean(won.map((x) => x.secs)))} s` : '—'} | ${won.length ? Math.round(mean(won.map((x) => x.pay))) : '—'} | ${mean(f.map((x) => x.plates)).toFixed(1)} |`;
};

it('flies every job off its board', { timeout: 3_600_000 }, () => {
  const rows: string[] = [], log: string[] = [];
  const wanted = (id: string): boolean => !ONLY.length || ONLY.includes(id);
  if (WHERE !== 'expanse') for (const pick of HUB_PICKS) {
    const start = (seed: number): World => { const j = journeyAtHub(5000 + seed, undefined, pick); return new World(77 + seed * 13, { mode: 'breakout', sortie: sortieDef(j), carry: j.carry, space: true }); };
    const first = start(0), posts = first.jobBoard.posts.filter((p) => wanted(p.def.id));
    for (const p of posts) {
      const f = Array.from({ length: RUNS }, (_, i) => {
        const w = start(i);
        // (a third note goes up once one of the first two is done)
        for (const q of ROAD_POSTINGS[p.key]!) if (q.id !== p.def.id) w.flags.add(`posted_${p.key}_${q.id}`);
        return flight(w, 400 + i, p.def.id, p.dock, PARTS[p.key]!);
      });
      rows.push(row(first.sortie.name, p.def.scene.name, first.jobBoard.away(first, p), f));
      for (const x of f) log.push(`${p.def.id} ${x.end} there=${Math.round(x.there)} secs=${Math.round(x.secs)} pay=${x.pay} plates=${x.plates} ${x.why}`);
    }
  }
  if (WHERE !== 'road') {
    // the Expanse: every note once in the first sectors, wherever the deal puts it
    const at = new Map<string, Flight[]>(), names = new Map<string, string>(), away = new Map<string, number[]>();
    for (let i = 0; i < RUNS; i++) for (let sector = 1; sector <= 4; sector++) {
      const make = (): World => {
        const j: Journey = newJourney(300 + i, false, 'road', undefined, true);
        startExpanse(j);
        j.expanse!.sector = sector;
        // (the ship of somebody who has flown the story: the last hub's, and a bit more)
        j.carry = { ...journeyAtHub(5000 + i, undefined, HUB_PICKS[HUB_PICKS.length - 1]!).carry, flags: [] };
        return new World(3000 + i, { mode: 'breakout', sortie: sortieDef(j), carry: j.carry, space: true });
      };
      for (const p of make().jobBoard.posts) {
        if (!wanted(p.def.id) || (at.get(p.def.id)?.length ?? 0) >= RUNS) continue;
        const w = make(), x = flight(w, 700 + i, p.def.id, p.dock, PARTS_LATE);
        at.set(p.def.id, [...(at.get(p.def.id) ?? []), x]);
        names.set(p.def.id, p.def.scene.name);
        away.set(p.def.id, [...(away.get(p.def.id) ?? []), w.jobBoard.away(w, p)]);
        log.push(`expanse${sector} ${p.def.id} ${x.end} there=${Math.round(x.there)} secs=${Math.round(x.secs)} pay=${x.pay} plates=${x.plates} ${x.why}`);
      }
    }
    for (const [id, f] of at) rows.push(row('The Expanse', names.get(id)!, mean(away.get(id)!), f));
  }
  if (process.env.POSTINGS_LOG) writeFileSync(process.env.POSTINGS_LOG, `${log.join('\n')}\n`);
  writeFileSync(OUT, `# The job postings, flown

Generated by \`npm run pilot:postings\`: the scripted pilot took each job off the board at its dock
(content/postings.ts), flew to it and played it, ${RUNS} times each on fixed seeds. Its ship has as many parts as a
journey has bought by then, and in the Expanse as many as by the end of the story. It buys nothing on the way. Times run from
casting off. Pilot numbers, not playtests: it flies straighter than a person, and is worse at a chase and at a gap in a patrol.

| Where | Job | From the dock | Won | Otherwise | Gets there | Done after | Pays (Cyrite) | Plates lost |
|---|---|---|---|---|---|---|---|---|
${rows.join('\n')}
`);
});
