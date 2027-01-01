import { describe, it } from 'vitest';
import { newJourney } from '../src/sim/journey';
import { holdBudget } from './budget';

describe('the message budget, Cerro to the Narrows', () => {
  it('shows her no more than each system allows', () => holdBudget(newJourney(5000, false, 'road', undefined, true), ['cerro', 'audit', 'halden', 'narrows']), 180_000);
});
