import { describe, expect, it } from 'vitest';
import type { SortieResult } from '../src/sim/breakout';
import { lanesFrom, regionOf, sysById } from '../src/sim/chart';
import { endSortie, newJourney, sortieDef, type Journey } from '../src/sim/journey';
import { threnAt, THREN_CYRITE } from '../src/sim/scatter';
import { newRun } from '../src/sim/run';
import { World } from '../src/sim/world';
import { migrate } from '../src/meta/save';

// Jump fluid left play on 28 November 2026. These hold the journey's side of that: Cyrite found between systems goes to the
// purse, nothing waits in a tank, and the Thren on the chart follow the purse (owner, 18 December 2026).

function result(carry: Journey['carry'], o: Partial<SortieResult> = {}): SortieResult {
  const r = newRun(1);
  r.escaped = (o.ended ?? 'jumped') === 'jumped';
  return { ended: 'jumped', time: 180, carry, run: r, calloway: false, callowayBeaten: false, huntDelay: 0, stall: 0, captain: null, notice: {}, ...o };
}

/**
 * A road journey sat at a system with a place that pays in parts (supplies and Cyrite), and a lane on from it. The road has dealt no place
 * that calls her away since 1 January 2027 (sim/situations.ts calmPlaces), and a wreck to strip is one, so the test lays one down itself.
 */
function atPartsPlace(seed: number): Journey {
  const j = newJourney(seed, false, 'road', undefined, true);
  const onward = (id: string) => lanesFrom(j.chart, id).map((l) => l.to).find((t) => regionOf(t) >= regionOf(sysById(j.chart, id)));
  let id = Object.entries(j.chart.places).find(([, p]) => p.reward === 'parts')?.[0];
  if (!id) {
    // (far out, as the old hunt found it: a lane on to a system with lanes of its own)
    id = [...j.chart.systems].reverse().find((s) => { const d = onward(s.id); return !!d && d.id !== j.chart.home && lanesFrom(j.chart, d.id).length > 1; })!.id;
    j.chart.places[id] = { id: 'derelict', seen: false, done: false, reward: 'parts' };
  }
  j.at = id;
  j.status = 'sortie';
  j.dest = onward(id)!.id;
  return j;
}

describe('Cyrite between systems', () => {
  it('a new journey has nothing in a tank', () => {
    for (const s of ['drifter', 'prospector', 'raider'] as const) expect(newJourney(3, false, 'road', s, true).carry.fuel).toBe(0);
  });

  it('a place paid in Cyrite pays the purse, and the next system sees it', () => {
    for (const seed of [1, 2, 777]) {
      const j = atPartsPlace(seed);
      const w = new World(2, { mode: 'breakout', sortie: sortieDef(j), carry: { ...j.carry, cyrite: 40 } });
      const out = endSortie(j, result(w.carry(), { place: true }));
      const paid = Number(/\+(\d+) Cyrite/.exec(out.lines.join(' '))?.[1]);
      expect(paid).toBeGreaterThan(0);
      expect(j.carry.cyrite).toBe(40 + paid);
      expect(j.carry.fuel).toBe(0);
      const next = new World(3, { mode: 'breakout', sortie: sortieDef(j), carry: j.carry });
      expect(next.cyrite).toBe(40 + paid);
    }
  });

  it('a save from before 30 gets what sat in its tank back as Cyrite', () => {
    const j = newJourney(7, false, 'road', undefined, true);
    const old = JSON.parse(JSON.stringify(j));
    old.version = 29;
    old.carry.cyrite = 50;
    old.carry.fuel = 12;
    const back = migrate(old)!;
    expect(back.carry.cyrite).toBe(62);
    expect(back.carry.fuel).toBe(0);
  });
});

describe('the Thren follow the purse on the chart', () => {
  it('the same jump lands a rich ship among more of them than a broke one', () => {
    const landed = (cyrite: number) => {
      const j = atPartsPlace(1);
      j.chart.thren = {};
      for (const { to } of lanesFrom(j.chart, j.dest!)) j.chart.thren[to.id] = 0.6;
      const carry = { ...j.carry, cyrite };
      j.carry = carry;
      endSortie(j, result({ ...carry }));
      return threnAt(j.chart, j.at);
    };
    expect(landed(THREN_CYRITE)).toBeGreaterThan(landed(0) + 0.05);
  });
});
