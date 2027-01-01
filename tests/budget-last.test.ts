import { describe, it } from 'vitest';
import { journeyAtHub } from '../src/sim/skip';
import { BY_YARDS, holdBudget } from './budget';

describe('the message budget, Yard Nine to the last gate', () => {
  it('shows her no more than each system allows', () => holdBudget(journeyAtHub(5000, undefined, 'yards'), ['y_nine', 'breaker', 'tollgate', 'h_forge', 'seam', 'l_toll', 'l_wane'], BY_YARDS), 180_000);
});
