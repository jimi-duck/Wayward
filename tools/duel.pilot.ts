import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { ARMIES, ARMY_ORDER, BATTLE, DUEL_SHIPS, duelShip, GATE, type ArmyId, type DuelShipId } from '../src/content/duel';
import { botControls } from '../src/sim/duel/bot';
import { DuelWorld, runLives } from '../src/sim/duel/world';

// ── the battle pilot ───────────────────────────────────────────────────────
// `npm run pilot:duel`: bots fight whole battles, three a side, for every pairing of armies, each way round, on the
// same seeds, and write docs/BALANCE-DUEL.md: who wins, how long a battle lasts, how lives are lost (kills or runs,
// pylons and turrets shot out), and how each ship of each ladder does. DUEL_SEEDS (default 8) sets the size.

const SEEDS = Number(process.env.DUEL_SEEDS ?? 8);
const OUT = process.env.DUEL_OUT ?? 'docs/BALANCE-DUEL.md';
const CAP = 15 * 60;

interface ShipTally { kills: number; deaths: number; lives: number[]; flown: number; }

it('flies every pairing', { timeout: 3_600_000 }, () => {
  const t0 = Date.now();
  const wins: Record<string, Record<string, [number, number]>> = {};
  const lengths: number[] = [], margins: number[] = [], runs: number[] = [], turrets: number[] = [], pylons: number[] = [];
  let runLost = 0, allLives = 0;
  const per: Record<string, ShipTally> = {};
  for (const s of DUEL_SHIPS) per[s.id] = { kills: 0, deaths: 0, lives: [], flown: 0 };
  let unlocked = [0, 0, 0], pilots = 0, unfinished = 0;
  for (const a of ARMY_ORDER) for (const b of ARMY_ORDER) {
    if (a === b) continue;
    for (let s = 0; s < SEEDS; s++) {
      const w = new DuelWorld(500 + s, [ARMIES[a].ships[0], ARMIES[b].ships[0]], undefined, 3);
      const born = new Map<number, number>();
      let downs = 0, pdowns = 0;
      while (w.state.won < 0 && w.time < CAP) {
        w.step(w.state.players.map((p, i) => (p && i < 2 ? botControls(w.state, w.arena, i) : null)));
        for (const e of w.events) {
          if (e.type === 'spawn') born.set(e.p, w.time);
          if (e.type === 'kill') {
            const v = w.state.players[e.p]!;
            per[v.ship]!.deaths++;
            per[v.ship]!.lives.push(w.time - (born.get(e.p) ?? 0));
            if (e.by !== null) { const k = w.state.players[e.by]!; per[k.ship]!.kills++; }
          }
          if (e.type === 'turretDown') downs++;
          if (e.type === 'pylonDown') pdowns++;
          if (e.type === 'run') { runLost += runLives(w.state.goal); allLives += runLives(w.state.goal); }
          if (e.type === 'kill') allLives++;
        }
        w.events.length = 0;
        if (w.state.tick % 60 === 0) for (const p of w.state.players) if (p?.alive) per[p.ship]!.flown++;
      }
      if (w.state.won < 0) { unfinished++; continue; }
      const win = w.state.armies[w.state.won]!;
      const key = [a, b].sort().join('/');
      wins[key] ??= {};
      const pair = (wins[key]![win] ??= [0, 0]);
      pair[0]++;
      lengths.push(w.time);
      margins.push(w.state.gates[w.state.won]!.lives / w.state.goal);
      runs.push(w.state.gates[0]!.runs + w.state.gates[1]!.runs);
      turrets.push(downs);
      pylons.push(pdowns);
      for (const p of w.state.players) if (p) { pilots++; unlocked[duelShip(p.ship).tier]!++; }
    }
  }
  const mean = (xs: number[]) => (xs.length ? xs.reduce((p, q) => p + q, 0) / xs.length : 0);
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const name = (id: ArmyId) => ARMIES[id].name;
  const lines: string[] = [];
  lines.push('# Duel balance', '');
  lines.push(`Written by \`npm run pilot:duel\`: bots fight whole battles, three a side, every pairing of armies each way round,`);
  lines.push(`${SEEDS} seeds a way. ${BATTLE.goal} lives a side; a kill takes one, a run through the gate ${runLives(BATTLE.goal)}. Bots are not people: this finds an army or a ship that`);
  lines.push('wins everything and how long a battle runs, not how one feels.', '');
  lines.push('**Wins by pairing**', '', '| Pairing | Wins | Wins |', '|---|---|---|');
  for (const [key, w] of Object.entries(wins)) {
    const [x, y] = key.split('/') as [ArmyId, ArmyId];
    const wx = w[x]?.[0] ?? 0, wy = w[y]?.[0] ?? 0;
    lines.push(`| ${name(x)} v ${name(y)} | ${name(x)} ${pct(wx / Math.max(1, wx + wy))} | ${name(y)} ${pct(wy / Math.max(1, wx + wy))} |`);
  }
  lines.push('', `**Battles**: ${lengths.length} finished, ${unfinished} not within ${CAP / 60} minutes. Mean length ${Math.round(mean(lengths))} s,`);
  lines.push(`shortest ${Math.round(Math.min(...lengths))} s, longest ${Math.round(Math.max(...lengths))} s. ${pct(runLost / Math.max(1, allLives))} of the lives lost to runs, the rest to kills;`);
  lines.push(`the winner ends with ${pct(mean(margins))} of its lives on average; ${mean(runs).toFixed(1)} runs, ${mean(pylons).toFixed(1)} pylons and ${mean(turrets).toFixed(1)} turrets shot out a battle.`);
  lines.push(`At the end, ships flown by tier: ${unlocked.map((n) => pct(n / Math.max(1, pilots))).join(' · ')}.`, '');
  lines.push('**Per ship**: kills and deaths per ten minutes flown, mean life.', '');
  lines.push('| Ship | Army | Tier | Kills / 10 min | Deaths / 10 min | Mean life |', '|---|---|---|---|---|---|');
  for (const s of DUEL_SHIPS) {
    const p = per[s.id]!, mins = Math.max(1, p.flown) / 600;
    lines.push(`| ${s.name} | ${name(s.army)} | ${s.tier + 1} | ${(p.kills / mins).toFixed(1)} | ${(p.deaths / mins).toFixed(1)} | ${Math.round(mean(p.lives))} s |`);
  }
  lines.push('', `Run took ${Math.round((Date.now() - t0) / 1000)} s.`, '');
  writeFileSync(OUT, lines.join('\n'));
  console.log(lines.join('\n'));
});

export type { DuelShipId };
