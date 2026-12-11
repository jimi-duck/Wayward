// Each system its own place (content/skies.ts): the road never flies two alike in a row, every road system has one, and
// no setting turns a sky red.
import { describe, expect, it } from 'vitest';
import { LEGS } from '../src/content/road';
import { REGIONS_LONG } from '../src/content/regions';
import { HUBS } from '../src/content/hubs';
import { PLATE_SYSTEMS, SETTINGS, SYSTEM_SETTINGS, settingOf } from '../src/content/skies';
import { PALETTE_COUNT, systemSky } from '../src/render/sky';
import { Color } from 'three';

/** The road as she flies it: each leg's stops, then its gate system. With `hubs`, the stops a hub folds in are skipped. */
function road(hubs: boolean): string[] {
  const folded = new Set(Object.values(HUBS).flatMap((h) => h.absorbed));
  return LEGS.flatMap((leg, i) => [...leg.map((s) => s.name!).filter((n) => !hubs || !folded.has(n)), REGIONS_LONG[i]!.gate]);
}

describe('every system its own place', () => {
  it('names a setting for every system on the road', () => {
    for (const n of road(false)) expect(SYSTEM_SETTINGS[n], n).toBeDefined();
    for (const n of PLATE_SYSTEMS) expect(SYSTEM_SETTINGS[n], n).toBeDefined();
  });

  it('never flies two systems of one setting in a row', () => {
    for (const hubs of [true, false]) {
      const r = road(hubs);
      for (let i = 1; i < r.length; i++) expect(SYSTEM_SETTINGS[r[i]!], `${r[i - 1]} -> ${r[i]}`).not.toBe(SYSTEM_SETTINGS[r[i - 1]!]);
    }
  });

  it('uses every setting on the road', () => {
    const used = new Set(road(true).map((n) => SYSTEM_SETTINGS[n]));
    for (const s of SETTINGS) expect(used.has(s), s).toBe(true);
  });

  it('steps an Expanse sector to a new setting each time, and leaves Cerro as it was built', () => {
    for (let n = 1; n < 40; n++) expect(settingOf({ system: `expanse_${n}` })).not.toBe(settingOf({ system: `expanse_${n + 1}` }));
    expect(settingOf({ name: 'Cerro', system: 'home', home: true })).toBeNull();
  });

  it('never turns a sky red', () => {
    const hsl = { h: 0, s: 0, l: 0 };
    for (let palette = 0; palette < PALETTE_COUNT; palette++) {
      for (const set of SETTINGS) {
        for (let seed = 1; seed < 40; seed++) {
          const sky = systemSky(seed * 7919, palette, set, undefined, 0);
          for (const c of [...sky.neb, sky.band, sky.accent, ...(sky.planet ? [sky.planet.colA, sky.planet.colB, sky.planet.atmo] : [])]) {
            (c as Color).getHSL(hsl);
            // a saturated colour, not a pale peach or a dark grey, inside the red band either side of 0
            if (hsl.s > 0.35 && hsl.l > 0.04 && hsl.l < 0.55) expect(hsl.h > 0.97 || hsl.h < 0.03, `palette ${palette} ${set} ${seed}`).toBe(false);
          }
        }
      }
    }
  });
});
