import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { ARENA_BOT_SKILL, ARMIES, DUEL_MAPS, DUEL_SHIPS, duelShip, MATCH, pickCode, type DuelShipId } from '../src/content/duel';
import { botControls, losing } from '../src/sim/duel/bot';
import { DuelWorld, type DuelControls } from '../src/sim/duel/world';
import { dhypot } from '../src/core/dmath';

// ── the Duel pilot ─────────────────────────────────────────────────────────
// `npm run pilot:duel-match`: two bots (the practice bot's skill) fly whole Duels, one against one, in every pairing of
// the twelve ships, each way round, and write docs/BALANCE-DUEL-MATCH.md: how long a round lasts, how rounds end, how
// often the fence closes, and how each ship does. Each bot keeps its ship for the whole match. DUEL_SEEDS (default 1)
// sets matches a pairing a way.

const SEEDS = Number(process.env.DUEL_SEEDS ?? 1);
const OUT = process.env.DUEL_OUT ?? 'docs/BALANCE-DUEL-MATCH.md';
const CAP = 20 * 60;

it('flies every pairing of ships', { timeout: 3_600_000 }, () => {
  const t0 = Date.now();
  const rounds: number[] = [], matches: number[] = [];
  const how = { kill: 0, time: 0, draw: 0 };
  let closed = 0, unfinished = 0, near = 0, fought = 0, unseen = 0;
  // runs: a ship starts boosting while behind (less ship left than the other); it broke contact if it was out of sight
  // for two seconds within ten
  let runs = 0, broke = 0, pings = 0, drops = 0, taken = 0;
  // per battle map: rounds, their lengths, how many ran out of time, trips through a jump gate, which end won
  const maps = DUEL_MAPS.map(() => ({ lens: [] as number[], time: 0, warps: 0, west: 0 }));
  const share = (p: { ship: DuelShipId; hull: number; shield: number }) => { const d = duelShip(p.ship); return (p.hull + p.shield) / (d.hull + d.shield); };
  const corner = [0, 0];
  // round wins and losses per ship, and per pairing (row's wins against the column)
  const per: Record<string, { won: number; lost: number }> = {};
  const grid: Record<string, Record<string, { won: number; lost: number }>> = {};
  for (const s of DUEL_SHIPS) { per[s.id] = { won: 0, lost: 0 }; grid[s.id] = {}; for (const o of DUEL_SHIPS) grid[s.id]![o.id] = { won: 0, lost: 0 }; }
  for (const a of DUEL_SHIPS) for (const b of DUEL_SHIPS) for (let s = 0; s < SEEDS; s++) {
    const ships: [DuelShipId, DuelShipId] = [a.id, b.id];
    const w = new DuelWorld(4000 + s * 997 + DUEL_SHIPS.indexOf(a) * 12 + DUEL_SHIPS.indexOf(b), ships, undefined, 1, 25, 'duel');
    let go = 0, wasFence = 1;
    const runFrom = [-1, -1], wasBoost = [false, false];
    while (w.state.match!.matchWon < 0 && w.time < CAP) {
      const m = w.state.match!;
      w.step(w.state.players.map((p, i): DuelControls | null => {
        if (!p || i > 1) return null;
        if (m.phase === 'pick') return { ...botControls(w.state, w.arena, i), pick: pickCode(ships[i]!), ready: true };
        return botControls(w.state, w.arena, i, { skill: ARENA_BOT_SKILL });
      }));
      if (m.fence < 1 && wasFence === 1) closed++;
      if (m.phase === 'fight') {
        const [p, q] = w.state.players;
        fought++;
        if (p && q && dhypot(p.s.x - q.s.x, p.s.z - q.s.z) < 110) near++;
        if ((p && p.hidden > 0) || (q && q.hidden > 0)) unseen++;
        [p, q].forEach((r, k) => {
          const o = k ? p : q;
          if (!r || !o) return;
          if (losing(r, o, { skill: ARENA_BOT_SKILL }, w.state, k) && !wasBoost[k] && runFrom[k]! < 0 && r.hidden === 0) { runFrom[k] = w.time; runs++; }
          if (runFrom[k]! >= 0 && r.hidden >= 2) { broke++; runFrom[k] = -1; }
          else if (runFrom[k]! >= 0 && (w.time - runFrom[k]! > 10 || !r.alive)) runFrom[k] = -1;
          wasBoost[k] = losing(r, o, { skill: ARENA_BOT_SKILL }, w.state, k);
        });
      }
      wasFence = m.fence;
      for (const e of w.events) {
        if (e.type === 'go') { go = w.time; wasFence = 1; runFrom.fill(-1); }
        if (e.type === 'ping') pings++;
        if (e.type === 'cell') drops++;
        if (e.type === 'cellTaken') taken++;
        if (e.type === 'warp') maps[m.map]!.warps++;
        if (e.type !== 'roundOver') continue;
        rounds.push(w.time - go);
        how[e.how]++;
        maps[m.map]!.lens.push(w.time - go);
        if (e.how === 'time') maps[m.map]!.time++;
        if (e.corner === 0) maps[m.map]!.west++;
        if (e.corner < 0) continue;
        corner[e.corner]!++;
        const win = ships[e.corner]!, lose = ships[1 - e.corner]!;
        per[win]!.won++; per[lose]!.lost++;
        grid[win]![lose]!.won++; grid[lose]![win]!.lost++;
      }
      w.events.length = 0;
    }
    if (w.state.match!.matchWon < 0) { unfinished++; continue; }
    matches.push(w.time);
  }
  const sorted = [...rounds].sort((x, y) => x - y);
  const q = (f: number) => Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * f))] ?? 0);
  const mean = (xs: number[]) => (xs.length ? xs.reduce((p, v) => p + v, 0) / xs.length : 0);
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const inBand = rounds.filter((r) => r >= 30 && r <= 90).length;
  const lines: string[] = [];
  lines.push('# Duel balance: one against one', '');
  lines.push('Written by `npm run pilot:duel-match`: two bots at the practice bot’s skill fly whole Duels (first to');
  lines.push(`${MATCH.toWin} rounds) in every pairing of the ${DUEL_SHIPS.length} ships, each way round, ${SEEDS} match${SEEDS === 1 ? '' : 'es'} a pairing a way; each keeps its`);
  lines.push(`ship for the match. A Duel's hits do 1/${MATCH.armour} of their damage. Bots are not people: this finds how long a round runs and`);
  lines.push('a ship that wins everything, not how a duel feels.', '');
  lines.push(`**Rounds**: ${rounds.length}. Length p10 ${q(0.1)} s, median ${q(0.5)} s, p90 ${q(0.9)} s; ${pct(inBand / Math.max(1, rounds.length))} between 30 and 90 s.`);
  lines.push(`Ended by a kill ${pct(how.kill / Math.max(1, rounds.length))}, on time ${pct(how.time / Math.max(1, rounds.length))}, drawn ${pct(how.draw / Math.max(1, rounds.length))}. The fence closed in ${pct(closed / Math.max(1, rounds.length))} of rounds. The two were within laser reach (110) ${pct(near / Math.max(1, fought))} of the fighting time, and one was out of the other's sight ${pct(unseen / Math.max(1, fought))} of it. Runs (a bot turning to run: shield low, behind): ${runs}, ${(runs / Math.max(1, rounds.length)).toFixed(1)} a round; ${pct(broke / Math.max(1, runs))} broke contact (out of sight for 2 s within 10 s). Radar contacts ${(pings / Math.max(1, rounds.length)).toFixed(1)} a round; supply drops ${(drops / Math.max(1, rounds.length)).toFixed(1)} a round, ${pct(taken / Math.max(1, drops))} taken.`);
  lines.push(`**Matches**: ${matches.length} finished, ${unfinished} not within ${CAP / 60} minutes; mean ${Math.round(mean(matches))} s (picks and counts included).`);
  lines.push(`**Ends**: the west end took ${pct(corner[0]! / Math.max(1, corner[0]! + corner[1]!))} of the rounds won (the field is mirrored: near half is right).`, '');
  lines.push('**Maps** (each match moves on to the next map)');
  lines.push('');
  lines.push('| Map | Rounds | Median length | On time | Gate trips a round | West end won |');
  lines.push('|---|---|---|---|---|---|');
  DUEL_MAPS.forEach((mp, k) => {
    const r = maps[k]!, n = Math.max(1, r.lens.length), ls = [...r.lens].sort((x, y) => x - y);
    lines.push(`| ${mp.name} | ${r.lens.length} | ${Math.round(ls[Math.floor(ls.length / 2)] ?? 0)} s | ${pct(r.time / n)} | ${(r.warps / n).toFixed(1)} | ${pct(r.west / n)} |`);
  });
  lines.push('');
  lines.push('**Ships** (rounds won of rounds decided, against every ship but itself)', '', '| Ship | Army | Rounds won | Best against | Worst against |', '|---|---|---|---|---|');
  const rows = DUEL_SHIPS.map((s) => {
    let won = 0, lost = 0, best = '', worst = '', bk = -1, wk = 2;
    for (const o of DUEL_SHIPS) {
      if (o.id === s.id) continue;
      const g = grid[s.id]![o.id]!;
      won += g.won; lost += g.lost;
      const k = g.won / Math.max(1, g.won + g.lost);
      if (k > bk) { bk = k; best = o.name; }
      if (k < wk) { wk = k; worst = o.name; }
    }
    return { s, k: won / Math.max(1, won + lost), best: `${best} ${pct(bk)}`, worst: `${worst} ${pct(wk)}` };
  }).sort((x, y) => y.k - x.k);
  for (const r of rows) lines.push(`| ${r.s.name} | ${ARMIES[r.s.army].name} | ${pct(r.k)} | ${r.best} | ${r.worst} |`);
  lines.push('', `${Math.round((Date.now() - t0) / 1000)} s to fly.`, '');
  writeFileSync(OUT, lines.join('\n'));
  console.log(lines.join('\n'));
});
