import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { DUEL_SHIPS, type DuelShipId } from '../src/content/duel';
import { botControls } from '../src/sim/duel/bot';
import { DuelWorld } from '../src/sim/duel/world';

// ── the duel pilot ─────────────────────────────────────────────────────────
// `npm run pilot:duel`: two bots fly every pairing of the roster on the same seeds and
// write docs/BALANCE-DUEL.md: who takes the kills, how long a life lasts, how a kill is made.
// DUEL_SEEDS (default 6) and DUEL_MINUTES (default 5) set the size.

const SEEDS = Number(process.env.DUEL_SEEDS ?? 6);
const MINUTES = Number(process.env.DUEL_MINUTES ?? 5);
const OUT = process.env.DUEL_OUT ?? 'docs/BALANCE-DUEL.md';

interface Tally { kills: number; deaths: number; lives: number[]; by: Record<string, number>; hits: number; shots: number; }

function match(a: DuelShipId, b: DuelShipId, seed: number): [Tally, Tally] {
  const w = new DuelWorld(seed, [a, b]);
  const t: [Tally, Tally] = [0, 1].map(() => ({ kills: 0, deaths: 0, lives: [], by: {}, hits: 0, shots: 0 })) as unknown as [Tally, Tally];
  const born = [0, 0];
  for (let n = 0; n < MINUTES * 3600; n++) {
    w.step([botControls(w.state, w.arena, 0), botControls(w.state, w.arena, 1)]);
    for (const e of w.events) {
      if (e.type === 'shot') t[e.p as 0 | 1].shots += e.n;
      if (e.type === 'hit' && e.by === 'laser') t[e.p === 0 ? 1 : 0].hits++;
      if (e.type === 'spawn') born[e.p] = w.time;
      if (e.type === 'kill') {
        const p = e.p as 0 | 1, k = p === 0 ? 1 : 0;
        t[p].deaths++;
        if (e.by !== null) t[k].kills++;
        t[p].lives.push(w.time - born[p]!);
        // what made the kill: the last hit's weapon
        const last = [...w.events].reverse().find((x) => x.type === 'hit' && x.p === e.p);
        const by = last && last.type === 'hit' ? last.by : 'other';
        if (e.by !== null) t[k].by[by] = (t[k].by[by] ?? 0) + 1;
      }
    }
    w.events.length = 0;
  }
  return t;
}

it('flies every pairing', { timeout: 3_600_000 }, () => {
  const ids = DUEL_SHIPS.map((s) => s.id);
  const name = (id: DuelShipId) => DUEL_SHIPS.find((s) => s.id === id)!.name;
  const share: Record<string, Record<string, number>> = {};
  const per: Record<string, { kills: number; deaths: number; lives: number[]; by: Record<string, number>; hits: number; shots: number }> = {};
  for (const id of ids) per[id] = { kills: 0, deaths: 0, lives: [], by: {}, hits: 0, shots: 0 };
  const t0 = Date.now();
  for (const a of ids) {
    share[a] = {};
    for (const b of ids) {
      let ka = 0, kb = 0;
      for (let s = 0; s < SEEDS; s++) {
        // each seed flown both ways round, so neither side keeps the same spawn
        for (const flip of [false, true]) {
          const [x, y] = flip ? match(b, a, 100 + s) : match(a, b, 100 + s);
          const ta = flip ? y : x, tb = flip ? x : y;
          ka += ta.kills; kb += tb.kills;
          if (a !== b) {
            const pa = per[a]!;
            pa.kills += ta.kills; pa.deaths += ta.deaths; pa.lives.push(...ta.lives); pa.hits += ta.hits; pa.shots += ta.shots;
            for (const [k, v] of Object.entries(ta.by)) pa.by[k] = (pa.by[k] ?? 0) + v;
          }
        }
      }
      share[a]![b] = ka + kb ? ka / (ka + kb) : 0.5;
    }
  }
  const mean = (xs: number[]) => xs.length ? xs.reduce((p, q) => p + q, 0) / xs.length : 0;
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const lines: string[] = [];
  lines.push('# Duel balance', '');
  lines.push(`Written by \`npm run pilot:duel\`: two bots fly every pairing of the roster, ${SEEDS} seeds each way round,`);
  lines.push(`${MINUTES} minutes a match. Bots are not people; this finds ships that win everything, not how a duel feels.`, '');
  lines.push('**Kill share**: the row ship\'s share of the kills against the column ship. 50% is even.', '');
  lines.push(`| | ${ids.map(name).join(' | ')} | Mean |`, `|---|${ids.map(() => '---|').join('')}---|`);
  for (const a of ids) {
    const others = ids.filter((b) => b !== a).map((b) => share[a]![b]!);
    lines.push(`| ${name(a)} | ${ids.map((b) => (a === b ? '–' : pct(share[a]![b]!))).join(' | ')} | ${pct(mean(others))} |`);
  }
  lines.push('', '**Per ship** (against the rest of the roster): kills and deaths per match, mean life, laser hit rate, what its kills were made with.', '');
  lines.push('| Ship | Kills / match | Deaths / match | Mean life | Laser hits | Kills by |', '|---|---|---|---|---|---|');
  const matches = (ids.length - 1) * SEEDS * 2;
  for (const a of ids) {
    const p = per[a]!;
    const by = Object.entries(p.by).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${v}`).join(', ');
    lines.push(`| ${name(a)} | ${(p.kills / matches).toFixed(1)} | ${(p.deaths / matches).toFixed(1)} | ${mean(p.lives).toFixed(0)} s | ${pct(p.shots ? p.hits / p.shots : 0)} | ${by} |`);
  }
  lines.push('', `Run took ${Math.round((Date.now() - t0) / 1000)} s.`, '');
  writeFileSync(OUT, lines.join('\n'));
  console.log(lines.join('\n'));
});
