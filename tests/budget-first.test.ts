import { describe, it } from 'vitest';
import { newJourney } from '../src/sim/journey';
import { BY_KESSEL, holdBudget } from './budget';

describe('the message budget, Cerro to the Narrows', () => {
  it('shows her no more than each system allows', () => holdBudget(newJourney(5000, false, 'road', undefined, true), ['cerro', 'audit', 'halden', 'narrows'], [], BY_KESSEL), 180_000);
});
