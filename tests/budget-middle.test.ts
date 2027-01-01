import { describe, it } from 'vitest';
import { journeyAtHub } from '../src/sim/skip';
import { BY_KESSEL, holdBudget } from './budget';

describe('the message budget, Kessel Hold to the Slow Door', () => {
  it('shows her no more than each system allows', () => holdBudget(journeyAtHub(5000, undefined, 'kessel'), ['m_kessel', 'rift', 'b_kessler', 'scrapgate', 'd_lantern', 'slowdoor'], BY_KESSEL), 180_000);
});
