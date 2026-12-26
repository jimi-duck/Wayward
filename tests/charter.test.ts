import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SCRIPT } from '../src/content/script';
import { GOV_PASS_LINE, SENTINEL_ASK, SENTINEL_REFUSE, SENTINEL_REFUSE_AGAIN } from '../src/sim/uplink';
import { CHARTER_TAG } from '../src/sim/charter';

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.ts$/.test(f) ? [p] : [];
  });
}

/** The quoted strings of a source file, comments taken out first. */
const strings = (src: string): string[] =>
  [...src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').matchAll(/'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g)].map((m) => m[1] ?? m[2] ?? '');

// The Charter (docs/CANON.md): the gate pass of the Chartered few. Yes or no, never a number.
describe('the Charter', () => {
  it('is what a locked gate checks for', () => {
    for (const line of [SENTINEL_REFUSE, SENTINEL_REFUSE_AGAIN, SENTINEL_ASK, GOV_PASS_LINE]) expect(line).toMatch(/Charter/);
    expect(CHARTER_TAG.freighter).toMatch(/Chartered/);
  });

  it('is never a score, a price or a count in anything the game shows', () => {
    const found: string[] = [];
    for (const f of files('src')) {
      if (f.includes(`${join('src', 'sim', 'duel')}`)) continue;
      for (const s of strings(readFileSync(f, 'utf8'))) {
        if (/\bChartere?d?\b|\bBonded\b/.test(s) && /(\{n\}|\d+ ?%|[+-]\d)/.test(s)) found.push(`${f}: ${s.slice(0, 80)}`);
      }
    }
    expect(found).toEqual([]);
  });
});

describe('the Threshold scene', () => {
  it('ends on a main beat, and every ending says what happens to the gates', async () => {
    const { THRESHOLD_ROWS } = await import('../src/content/script/threshold');
    const { ENDINGS } = await import('../src/content/endings');
    expect(THRESHOLD_ROWS.filter((r) => r.main).map((r) => r.id)).toEqual(['th_ready', 'th_relay']);
    for (const r of THRESHOLD_ROWS) expect(SCRIPT.some((x) => x.id === r.id && x.stop === r.stop), r.id).toBe(true);
    for (const e of ENDINGS) expect(e.road.lines.filter((l) => l.slot === 'charter' && !l.if).length, e.id).toBe(1);
  });
});
