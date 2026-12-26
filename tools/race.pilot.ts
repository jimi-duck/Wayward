import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { ARMIES, DUEL_SHIPS, duelShip, type DuelShipId } from '../src/content/duel';
import { CLASSES, ITEM_IDS, ITEMS, RACE, RIVALS, TRACKS, type ClassId, type ItemId, type TrackId } from '../src/content/race';
import { Rng } from '../src/sim/rng';
import { RaceWorld, type Entry, type RaceOpts } from '../src/sim/race/world';

// ── the race pilot ─────────────────────────────────────────────────────────
// `npm run pilot:race`: eight bots race whole races on every track and write docs/BALANCE-RACE.md. Three sets:
//  · a race as it plays at Pilot class: the seven rivals with their styles and skills spread over the class (the cup
//    rival sharpest, as app.ts lines them up), and a stand-in for you at the back of the grid (skill 0.85, your ship
//    drawn at random). How long a race runs, how often the lead changes, how often the race is won from fourth or
//    lower at the last lap, how much time is spent off the lane, the items, the tows.
//  · the classes: the same field at Cadet and Ace, for how long a race runs.
//  · the ships: every bot at one skill, line-ups drawn at random, so what is left is the ship. Each ship's share of the
//    wins against the races it was in (a fair share is one in eight), and its mean place.
// Bots are not people: this finds a race that drags, a ship that wins everything and items that never matter, not fun.
// RACE_SEEDS (default 24) races a track a set.

const SEEDS = Number(process.env.RACE_SEEDS ?? 24);
const OUT = process.env.RACE_OUT ?? 'docs/BALANCE-RACE.md';
const CAP = 60 * 60 * 6;
const pct = (a: number, b: number): string => `${b ? Math.round((a / b) * 100) : 0}%`;
const q = (xs: number[], k: number): number => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(k * s.length))]! : 0; };

function lineUp(rng: Rng): DuelShipId[] {
  const ids = DUEL_SHIPS.map((d) => d.id);
  for (let k = ids.length - 1; k > 0; k--) { const j = Math.floor(rng.next() * (k + 1)); [ids[k], ids[j]] = [ids[j]!, ids[k]!]; }
  return ids.slice(0, RACE.seats);
}

interface Tally {
  races: number; unfinished: number; length: number[]; leads: number[]; fromBack: number; spunLeader: number;
  dusty: number; steps: number; tows: number; uses: Record<string, number>; hits: Record<string, number>; blocked: number; crates: number;
  gaps: number[];
}
const tally = (): Tally => ({ races: 0, unfinished: 0, length: [], leads: [], fromBack: 0, spunLeader: 0, dusty: 0, steps: 0, tows: 0, uses: {}, hits: {}, blocked: 0, crates: 0, gaps: [] });

/** The field as the game lines it up at a class: seven rivals by seed, the cup rival last and sharpest, your stand-in. */
function rivals(cls: ClassId, rng: Rng): { entries: Entry[]; opts: RaceOpts } {
  const C = CLASSES[cls], pool = RIVALS.filter((x) => !x.ace);
  const pick = cls === 'ace' ? RIVALS.filter((x) => x.ace) : [];
  while (pick.length < RACE.seats - 1) pick.push(pool.splice(Math.floor(rng.next() * pool.length), 1)[0]!);
  const cup = pick.splice(Math.floor(rng.next() * pick.length), 1)[0]!;
  const n = RACE.seats - 1;
  const you = DUEL_SHIPS[Math.floor(rng.next() * DUEL_SHIPS.length)]!.id;
  const entries: Entry[] = [
    { ship: you, bot: true, skill: 0.85 },
    ...pick.map((x, k) => ({ ship: x.ship, bot: true, skill: C.skills[0] + (C.skills[1] - C.skills[0]) * (k / Math.max(1, n - 1)), rival: x.id })),
    { ship: cup.ship, bot: true, skill: C.skills[1], rival: cup.id },
  ];
  return { entries, opts: { cls, rival: entries.length - 1, hunt: 0 } };
}

function race(track: TrackId, field: DuelShipId[] | { entries: Entry[]; opts: RaceOpts }, seed: number, skill: number | null, t: Tally, per?: Record<string, { won: number; in: number; places: number }>): void {
  const entries: Entry[] = Array.isArray(field) ? field.map((ship) => ({ ship, bot: true })) : field.entries;
  const w = new RaceWorld(track, entries, seed, undefined, undefined, Array.isArray(field) ? {} : field.opts);
  if (skill !== null) for (const r of w.state.racers) if (r) r.skill = skill;
  let leader = -1, leads = 0, atFinal: number[] | null = null;
  for (let k = 0; k < CAP && w.state.phase !== 'done'; k++) {
    w.step([]);
    const st = w.state;
    if (st.phase === 'race' && st.clock > 3) {
      if (leader >= 0 && st.order[0] !== leader) leads++;
      leader = st.order[0]!;
    }
    for (const r of st.racers) if (r && r.finish < 0 && st.phase === 'race') { t.steps++; if (r.dusty) t.dusty++; }
    for (const e of w.events) {
      if (e.type === 'final') atFinal = st.racers.map((r) => r?.place ?? 0);
      else if (e.type === 'tow') t.tows++;
      else if (e.type === 'use') t.uses[e.item] = (t.uses[e.item] ?? 0) + 1;
      else if (e.type === 'hit') {
        t.hits[e.item] = (t.hits[e.item] ?? 0) + 1;
        if (e.item !== 'web' && st.final && st.order[0] === e.p) t.spunLeader++;
      } else if (e.type === 'blocked' || e.type === 'guard') t.blocked++;
      else if (e.type === 'crate') t.crates++;
    }
    w.events.length = 0;
  }
  const st = w.state;
  t.races++;
  if (st.phase !== 'done') { t.unfinished++; return; }
  const win = st.order[0]!, winner = st.racers[win]!;
  t.length.push(winner.finish);
  t.leads.push(leads);
  if (atFinal && atFinal[win]! >= 4) t.fromBack++;
  const second = st.racers[st.order[1]!]!;
  if (second.finish >= 0) t.gaps.push(second.finish - winner.finish);
  if (per) st.order.forEach((seat, k) => { const r = st.racers[seat]!; const p = per[r.ship]!; p.in++; p.places += k + 1; if (k === 0) p.won++; });
}

it('races every track', { timeout: 3_600_000 }, () => {
  const t0 = Date.now();
  const rows: string[] = [];
  const per: Record<string, { won: number; in: number; places: number }> = {};
  for (const d of DUEL_SHIPS) per[d.id] = { won: 0, in: 0, places: 0 };
  const all = tally();
  const tracks: Array<{ id: TrackId; t: Tally }> = [];
  const byClass: Record<'cadet' | 'ace', Tally> = { cadet: tally(), ace: tally() };
  for (const def of TRACKS) {
    const t = tally(), rng = new Rng(0xace + def.seed);
    for (let s = 0; s < SEEDS; s++) race(def.id, rivals('pilot', rng), 1000 + s * 7919, null, t);
    for (const cls of ['cadet', 'ace'] as const) for (let s = 0; s < SEEDS / 2; s++) race(def.id, rivals(cls, rng), 3000 + s * 7919, null, byClass[cls]);
    // the ships: one skill for all
    const ships = tally();
    for (let s = 0; s < SEEDS * 2; s++) race(def.id, lineUp(rng), 5000 + s * 104729, 0.85, ships, per);
    tracks.push({ id: def.id, t });
    for (const k of Object.keys(t) as Array<keyof Tally>) {
      const a = all[k], b = t[k];
      if (Array.isArray(a) && Array.isArray(b)) a.push(...b);
      else if (typeof a === 'number' && typeof b === 'number') (all[k] as number) += b;
      else if (typeof a === 'object' && typeof b === 'object') for (const [n, v] of Object.entries(b as Record<string, number>)) (a as Record<string, number>)[n] = ((a as Record<string, number>)[n] ?? 0) + v;
    }
  }
  const fin = (t: Tally): number => t.races - t.unfinished;
  rows.push('# Race balance', '');
  rows.push(`Written by \`npm run pilot:race\`: eight bots race whole races (${RACE.laps} laps) on every track. ${SEEDS} races a track at Pilot`);
  rows.push('class with the seven rivals as the game lines them up and a stand-in for you at the back; half as many at Cadet and');
  rows.push('at Ace; then twice as many with every bot at one skill (0.85) and ships drawn at random, for the ship table. Bots');
  rows.push('are not people: this finds a race that drags, a ship that wins everything and items that never matter, not');
  rows.push('whether it is fun. Targets from the plan in brackets.', '');
  rows.push('| Track | Races | Winner home (median, p10 to p90) | Lead changes (median) | Won from 4th or lower at the last lap | 1st to 2nd (median) | Off the lane | Tows a race |');
  rows.push('|---|---|---|---|---|---|---|---|');
  for (const { id, t } of tracks) {
    const name = TRACKS.find((x) => x.id === id)!.name;
    rows.push(`| ${name} | ${fin(t)} of ${t.races} | ${q(t.length, 0.5).toFixed(0)} s (${q(t.length, 0.1).toFixed(0)} to ${q(t.length, 0.9).toFixed(0)}) | ${q(t.leads, 0.5)} | ${pct(t.fromBack, fin(t))} | ${q(t.gaps, 0.5).toFixed(1)} s | ${pct(t.dusty, t.steps)} | ${(t.tows / Math.max(1, t.races)).toFixed(1)} |`);
  }
  rows.push('', `**All tracks** (targets in brackets): winner home median ${q(all.length, 0.5).toFixed(0)} s (120 to 180); lead changes median ${q(all.leads, 0.5)} (3 or more);`);
  rows.push(`won from 4th or lower at the last lap ${pct(all.fromBack, fin(all))} (10 to 20%); off the lane ${pct(all.dusty, all.steps)} (under 5%);`);
  rows.push(`the leader spun out on the last lap ${(all.spunLeader / Math.max(1, fin(all))).toFixed(2)} times a race (under 1).`, '');
  rows.push('**Classes**, all tracks: winner home median ' + (['cadet', 'ace'] as const).map((c) => `${CLASSES[c].name} ${q(byClass[c].length, 0.5).toFixed(0)} s (${fin(byClass[c])} of ${byClass[c].races} finished, lead changes ${q(byClass[c].leads, 0.5)})`).join(', ') + `; Pilot ${q(all.length, 0.5).toFixed(0)} s.`, '');
  const used = Object.values(all.uses).reduce((a, b) => a + b, 0);
  rows.push('**Items**, a race on average: crates taken ' + (all.crates / Math.max(1, all.races)).toFixed(1) + ', hits stopped by a shield or a held mine ' + (all.blocked / Math.max(1, all.races)).toFixed(1) + `; each racer used an item every ${(all.steps / 60 / Math.max(1, used)).toFixed(1)} s while racing (12 to 15).`, '');
  rows.push('| Item | Used a race | Hits a race | Weight level / 3 s / 6 s back |', '|---|---|---|---|');
  for (const id of ITEM_IDS as readonly ItemId[]) rows.push(`| ${ITEMS[id].name} | ${((all.uses[id] ?? 0) / Math.max(1, all.races)).toFixed(1)} | ${all.hits[id] !== undefined ? ((all.hits[id]! / Math.max(1, all.races)).toFixed(1)) : '–'} | ${ITEMS[id].near} / ${ITEMS[id].mid} / ${ITEMS[id].far} |`);
  rows.push('', `**Ships** (every bot at one skill; a fair share of wins is ${Math.round(100 / RACE.seats)}%, target 9 to 16%: the plan's 12 to 22% was for six on the grid)`, '');
  rows.push('| Ship | Army | Races | Wins | Mean place |', '|---|---|---|---|---|');
  const shipRows = DUEL_SHIPS.map((d) => ({ d, p: per[d.id]! })).sort((a, b) => b.p.won / Math.max(1, b.p.in) - a.p.won / Math.max(1, a.p.in));
  for (const { d, p } of shipRows) rows.push(`| ${duelShip(d.id).name} | ${ARMIES[d.army].name} | ${p.in} | ${pct(p.won, p.in)} | ${(p.places / Math.max(1, p.in)).toFixed(1)} |`);
  rows.push('', `${Math.round((Date.now() - t0) / 1000)} s to fly.`, '');
  writeFileSync(OUT, rows.join('\n'));
});
