import { describe, expect, it } from 'vitest';
import { askLine } from '../src/sim/ask';
import { WALL } from '../src/content/wall';

// Ask ADA (sim/ask.ts): one line from what the objective and the Wall already say.

describe('Ask ADA', () => {
  it('says the objective, then what is still open', () => {
    const open = WALL.find((w) => w.ask === 'Who signed the closing order?')!;
    expect(askLine({ goal: 'Ilse’s skiff · coming alongside', open })).toBe('“Ilse’s skiff, coming alongside. Still open: who signed the closing order?”');
  });

  it('in a hub, asks the region’s question', () => {
    expect(askLine({ goal: 'Jump to Tallyhouse', question: 'Who signed the order that shut the gates?' })).toBe('“Jump to Tallyhouse. What we’re here to learn: who signed the order that shut the gates?”');
  });

  it('never says nothing', () => {
    expect(askLine({})).toMatch(/Juno/);
  });
});
