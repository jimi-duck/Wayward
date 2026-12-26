import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// docs/CANON.md (owner, 18 December 2026): words that belong to an older story and must never reach the player again.
// Scans the string literals in src (comments are left out), so a stale line anywhere in the game fails here.
const BANNED: Array<[RegExp, string]> = [
  [/seventy years/i, 'the Severance was twenty-five years ago'],
  [/ninety-four|\b94 ?%/i, 'the lie is the Varo Cascade, not a Krail figure'],
  [/Krail (shortage|reserves?|ran out|running out|ran short)/i, 'the gates never shut for want of Krail'],
  [/Day 25,571/, 'the day count is 9,131'],
  [/civic score/i, 'the Civic Score is gone from the game (2026-10-20)'],
  [/\bDraper\b/, 'the foreman left the story with the strike; Kellern calls as Accounts'],
  [/\bten years\b/i, 'Lucan Calloway signed for five years'],
  [/translated by the Voice/i, 'the Thren are never translated (docs/SENTINELS.md)'],
  // names the copy review of 26 December 2026 took off the screen (docs/COPY.md has the whole list)
  [/\bContinuance\b/, 'say the government'],
  [/\bSeverance\b/, 'say the lockdown'],
  [/\bCovenant\b|\bAccord\b/, 'say the Promise'],
  [/\bthe Scatter\b/i, 'say the outer systems'],
  [/\bthe Gutter\b/i, 'say the gangs'],
  [/\bthe Lantern\b(?! Mile)/i, 'say the Night Shift'],
];

/** What a browser or a phone says about the game itself: the page, and the description shown when it is installed. */
const PAGES = ['index.html', 'public/manifest.webmanifest'];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.ts$/.test(f) ? [p] : [];
  });
}

/** The quoted strings of a source file, comments taken out first. */
function strings(src: string): string[] {
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
  return [...code.matchAll(/'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`|"((?:[^"\\\n]|\\.)*)"/g)].map((m) => m[1] ?? m[2] ?? m[3] ?? '');
}

describe('the canon', () => {
  it('keeps the older story’s words out of every line the game can show', () => {
    const found: string[] = [];
    for (const f of files('src')) {
      for (const s of strings(readFileSync(f, 'utf8'))) {
        for (const [re, why] of BANNED) if (re.test(s)) found.push(`${f}: “${s.slice(0, 80)}” (${why})`);
      }
    }
    expect(found).toEqual([]);
  });

  it('keeps them out of the page and the install description too', () => {
    const found = PAGES.flatMap((f) => {
      const text = readFileSync(f, 'utf8').replace(/<!--[\s\S]*?-->/g, '');
      return BANNED.flatMap(([re, why]) => (re.test(text) ? [`${f}: “${re.exec(text)![0]}” (${why})`] : []));
    });
    expect(found).toEqual([]);
  });
});
