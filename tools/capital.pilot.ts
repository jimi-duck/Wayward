import { it } from 'vitest';
import { LEGS } from '../src/content/road';
import { regionOf, sysById } from '../src/sim/chart';
import { endSortie, newJourney, plot, sortieDef } from '../src/sim/journey';
import { World } from '../src/sim/world';
import { flyWorld, type Policy, type Strategy } from './pilot';
import { planRoute } from './route';

// `npm run pilot:capital`: the Story road's capital ship fights, by the scripted pilot: how long each took, how it ended,
// how much of her hull the pilot spent. Prints a table; writes nothing. CAP_RUNS sets seeds.
const RUNS = Number(process.env.CAP_RUNS ?? 3);
const STRAT: Strategy = { kind: 'focus', branch: 'torpedo', second: 'defence' };
const POLICIES: Policy[] = ['fight', 'run'];

it('flies the road and reports its capital fights', () => {
  const rows: Array<{ faction: string; outcome: string; seconds: number; hpLeft: number; leg: number; policy: string }> = [];
  const through: string[] = [];
  for (const policy of POLICIES) for (let seed = 1; seed <= RUNS; seed++) {
    const j = newJourney(seed, false, 'road', undefined, true);
    let n = 0;
    while (j.status !== 'over' && n < 90) {
      if (j.status === 'chart') plot(j, planRoute(j));
      const def = sortieDef(j);
      const leg = Math.max(0, regionOf(sysById(j.chart, j.at)));
      const w = new World(seed * 31 + n * 7 + 1, { mode: 'breakout', sortie: def, carry: j.carry });
      const r = flyWorld(w, seed * 31 + n, STRAT, { maxTime: 1500, breakout: true, policy });
      for (const f of r.bossFights) rows.push({ ...f, leg, policy });
      if (w.phase !== 'over') break;
      endSortie(j, w.result());
      n++;
    }
    through.push(`${policy}#${seed}: ${j.status === 'over' ? j.end : 'stuck'} after ${n} stops`);
  }
  const by = new Map<string, typeof rows>();
  for (const r of rows) { const k = `${r.policy} ${r.faction}`; by.set(k, [...(by.get(k) ?? []), r]); }
  console.log(through.join('\n'));
  console.log('policy faction | fights | killed | died | escaped | mean s | mean hp left (not killed)');
  for (const [k, v] of [...by].sort()) {
    const c = (o: string) => v.filter((r) => r.outcome === o).length;
    const nk = v.filter((r) => r.outcome !== 'killed');
    console.log(`${k} | ${v.length} | ${c('killed')} | ${c('died')} | ${c('escaped')} | ${(v.reduce((a, r) => a + r.seconds, 0) / v.length).toFixed(0)} | ${nk.length ? (nk.reduce((a, r) => a + r.hpLeft, 0) / nk.length).toFixed(2) : '-'}`);
  }
  console.log(`total fights ${rows.length}, by leg: ${LEGS.map((_, i) => rows.filter((r) => r.leg === i).length).join(' ')}`);
}, 3_600_000);
