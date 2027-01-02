import { describe, expect, it } from 'vitest';
import { SCRIPT } from '../src/content/script';
import { ESCORTS_BARRED } from '../src/sim/world';

// The midpoint reversal (fresh review plan, item 14): the Covenant bars the convoys' armed escorts at the Tollgate.
describe('the midpoint reversal', () => {
  const row = (id: string) => SCRIPT.find((r) => r.id === id)!;

  it('comes as the Governor’s field drops at the Tollgate, and sets the flag the swarms read', () => {
    expect(row('tg_cost').on).toMatchObject({ on: 'flag', flag: 'field_dropped' });
    expect(row('tg_cost').do).toEqual({ wall: 'escorts_barred' });
    expect(row('tg_cost').main).toBe(true);
    expect(ESCORTS_BARRED).toBeGreaterThan(0.5);
    expect(ESCORTS_BARRED).toBeLessThan(1);
  });

  it('has someone aboard the train that went on alone answer for it, only once the escorts are barred', () => {
    expect(row('hf_kestrel').on).toMatchObject({ on: 'flag', flag: 'sight_hf_kestrel' });
    expect(row('hf_kestrel').if?.has).toContain('escorts_barred');
    // (a survivor answers once she has got them out: the Kestrel is Hollowforge's favour since 1 January 2027)
    expect(row('hf_train').on).toMatchObject({ on: 'flag', flag: 'kestrel_over' });
    expect(row('hf_train').if?.has).toContain('escorts_barred');
    expect(row('hf_core_cost').on).toMatchObject({ on: 'after', row: 'hf_train' });
  });

  it('shows the first convoy that went on alone at Ashdeep, only once the escorts are barred', () => {
    for (const id of ['ha_train_seen', 'ha_train']) {
      expect(row(id).stop).toBe('h_ashdeep');
      expect(row(id).if?.has).toContain('escorts_barred');
    }
  });
});
