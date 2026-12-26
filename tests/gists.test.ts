import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GISTS } from '../src/content/script/gists';
import { SCRIPT } from '../src/content/script';
import { SHORT } from '../src/content/script/short';

// A person's message in flight is its short version (content/script/gists.ts): twelve words at the most, on a person's radio row.

const words = (s: string) => s.replace(/[“”]/g, '').split(/\s+/).filter(Boolean).length;

describe('gists', () => {
  it('each belongs to a radio row of a person, and is shorter than the line it stands for', () => {
    for (const [id, gist] of Object.entries(GISTS)) {
      const row = SCRIPT.find((r) => r.id === id);
      expect(row, id).toBeTruthy();
      expect('radio' in row!.do, id).toBe(true);
      if (!('radio' in row!.do)) continue;
      expect(row!.do.radio.caller, id).not.toBe('core');
      expect(row!.do.radio.gist, id).toBe(gist);
      expect(words(gist), id).toBeLessThan(words(row!.do.radio.text));
    }
  });

  it('are twelve words at the most', () => {
    for (const [id, gist] of Object.entries(GISTS)) expect(words(gist), id).toBeLessThanOrEqual(12);
  });

  it('short versions of lines off the script are twelve words at the most, and shorter than the line', () => {
    for (const [line, short] of Object.entries(SHORT)) {
      expect(words(short), short).toBeLessThanOrEqual(12);
      expect(words(short), short).toBeLessThan(words(line));
    }
  });

  it('short versions stand for a line that is still in the game', () => {
    // a rewritten line leaves its key behind, and the flight then shows the whole of it (eleven had, by 26 December 2026)
    const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : f.name.endsWith('.ts') && f.name !== 'short.ts' ? [join(dir, f.name)] : []));
    const all = ['src/content', 'src/sim'].flatMap(files).map((f) => readFileSync(f, 'utf8')).join('\n');
    for (const line of Object.keys(SHORT)) expect(all.includes(line), line).toBe(true);
  });
});
