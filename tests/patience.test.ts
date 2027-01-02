import { describe, expect, it } from 'vitest';
import { SAM_TIP } from '../src/content/calloway';
import { STEP } from '../src/core/loop';
import type { InputFrame } from '../src/input/types';
import { finaleCard, nemesis, newDossier } from '../src/sim/calloway';
import { CARD_BY_ID } from '../src/sim/comms';
import { sortieDef } from '../src/sim/journey';
import { PATIENCE_STOPS } from '../src/sim/patience';
import { scriptKey } from '../src/sim/road';
import { journeyAtHub } from '../src/sim/skip';
import { World } from '../src/sim/world';

// The Governor's ship, where it is there to see (sim/patience.ts, the calmer story, 1 January 2027: "when the Governor appears, it should
// mean something"). Four meetings: the Narrows (tests/narrows.test.ts), the Tollgate, the way out of the Last Toll, and the last gate.

const NO: InputFrame = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' };

/** One of the road's stops as she flies in, with nobody else after her. */
function at(script: string, flags: string[] = []): World {
  const j = journeyAtHub(7);
  j.status = 'sortie';
  j.at = j.chart.systems.find((s) => scriptKey(j.chart, s) === script)!.id;
  j.carry.flags.push(...flags);
  return new World(11, { mode: 'breakout', sortie: { ...sortieDef(j), pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, place: null, thren: 0, calloway: Infinity }, carry: j.carry });
}

/** Hold the ship still for `secs`, or until `done`; the jumps anybody made, and the cards that opened (left open). */
function hold(w: World, secs: number, done: () => boolean = () => false): Array<{ x: number; z: number }> {
  const jumps: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < secs / STEP && !done(); i++) {
    w.ship.vx = w.ship.vz = 0;
    w.ship.invuln = 99;
    w.step(STEP, NO);
    for (const e of w.events.splice(0)) if (e.type === 'hullJumped') jumps.push({ x: e.x, z: e.z });
  }
  return jumps;
}
const from = (p: { x: number; z: number }, q: { x: number; z: number }) => Math.hypot(p.x - q.x, p.z - q.z);
/** How far from the gate it stands at a stop, with Juno a long way off. */
const stands = (stop: string) => Math.hypot(PATIENCE_STOPS[stop]!.stand.side, PATIENCE_STOPS[stop]!.stand.beyond);

describe('the Patience, at the Tollgate', () => {
  it('is beside the gate from the start, and goes as her field drops', () => {
    const w = at('tollgate'), gate = w.bk!.lane;
    hold(w, 1);
    expect(w.patience?.label).toBe(PATIENCE_STOPS.tollgate!.label);
    // it is scenery: it is no hull of the fight's, so no gun, scan or AI has anything to do with it
    expect(w.aliens.some((a) => from(a, w.patience!) < 20)).toBe(false);
    const held = from(w.patience!, gate);
    expect(held).toBeCloseTo(stands('tollgate'), 1);
    hold(w, 14);
    expect(from(w.patience!, gate)).toBeCloseTo(held, 1);
    w.flags.add('field_dropped');
    hold(w, 4);
    expect(from(w.patience!, gate)).toBeGreaterThan(held);
    const out = hold(w, 20, () => !w.patience);
    expect(w.patience).toBeNull();
    // (round and away, not through the gate it was holding)
    expect(out).toHaveLength(1);
    expect(from(out[0]!, gate)).toBeGreaterThan(200);
    // and it does not come back
    hold(w, 5);
    expect(w.patience).toBeNull();
  });
});

describe('the Patience, on the way out of the Last Toll', () => {
  const READY = ['oren_asked', 'berth_last_oren', 'light_1', 'light_2', 'light_3', 'lamp_1', 'lamp_2', 'lamp_3', 'implant_kept'];
  /** Ships that have come in through the gate since it opened. */
  const traders = (w: World) => w.aliens.filter((a) => a.ward?.errand?.toLowerCase().includes('from the jump gate')).length;

  it('is the first thing through the gate once it is open, with Sam aboard, and only then', () => {
    const w = at('l_toll', [...READY, 'sam_taken']), gate = w.bk!.lane;
    hold(w, 12);
    expect(w.patience).toBeNull();
    w.flags.add('relay_l_toll');
    const out = hold(w, 10, () => !!w.patience);
    expect(w.patience?.label).toBe('The Patience · Sam’s on board');
    expect([out.length, from(out[0]!, gate), from(w.patience!, gate)].map(Math.round)).toEqual([1, 0, 0]);
    // it parks across her way, side on, on her side of the gate
    hold(w, 9);
    const p = w.patience!, L = Math.hypot(gate.x, gate.z), nose = [Math.cos(p.face), -Math.sin(p.face)];
    expect(from(p, gate)).toBeCloseTo(stands('l_toll'), 0);
    expect(from(p, w.ship)).toBeLessThan(from(gate, w.ship));
    expect(Math.abs((nose[0]! * gate.x + nose[1]! * gate.z) / L)).toBeLessThan(0.15);
    // and has the gate to herself: the trade waits until she has gone back through it
    expect(traders(w)).toBe(0);
    w.flags.add('calloway_tolled');
    hold(w, 1);
    expect(traders(w)).toBe(2);
    // (a journey where nobody was taken has nobody to bring)
    const free = at('l_toll', [...READY, 'relay_l_toll']);
    hold(free, 3);
    expect(free.patience).toBeNull();
    expect(traders(free)).toBe(2);
  });

  it('has her say so once the ship is there to see, and then goes through the gate ahead of Juno', () => {
    for (const [turned, card] of [[false, 'story_calloway_toll'], [true, 'story_calloway_toll_turned']] as const) {
      for (const c of CARD_BY_ID[card]!.choices) {
        const w = at('l_toll', [...READY, 'sam_taken', ...(turned ? ['calloway_turned'] : [])]), gate = w.bk!.lane;
        hold(w, 1);
        // Florence, woken: both her questions answered
        const relay = w.gateRelay!;
        for (let i = 0; i < 120 && !w.flags.has('relay_l_toll'); i++) {
          w.ship.x = relay.x + 3; w.ship.z = relay.z;
          hold(w, 1, () => !!w.comms);
          if (w.comms) w.answer(w.comms.def.id === 'board_last_1' ? 'keys' : 'people');
        }
        expect(w.flags.has('relay_l_toll')).toBe(true);
        // and on toward the open gate
        const L = Math.hypot(gate.x, gate.z);
        w.ship.x = gate.x * (1 - 110 / L); w.ship.z = gate.z * (1 - 110 / L);
        hold(w, 60, () => !!w.comms);
        expect(w.comms?.def.id, card).toBe(card);
        // in sight, in its place, and close: between her and the gate
        expect(from(w.patience!, { x: w.patience!.hx, z: w.patience!.hz })).toBeLessThan(4);
        expect(from(w.patience!, w.ship)).toBeLessThan(60);
        expect(from(w.patience!, gate)).toBeLessThan(from(w.ship, gate));
        expect(w.answer(c.id), c.id).toBe(true);
        const out = hold(w, 30, () => !w.patience);
        expect(w.patience, `${card} ${c.id}`).toBeNull();
        expect(from(out[0]!, gate), 'through the gate').toBeLessThan(2);
        // (the way out is Juno's now)
        expect(w.gateWhy).toBe('');
      }
    }
  });
});

describe('the Patience, at the last gate', () => {
  /** Wane Rest, with Calloway's last card open. */
  const met = (flags: string[] = []) => {
    const j = journeyAtHub(7, undefined, 'last');
    j.carry.flags = [...new Set([...j.carry.flags, 'sam_taken', 'calloway_tolled', ...flags])];
    const s = j.chart.systems.find((x) => scriptKey(j.chart, x) === 'l_wane')!;
    j.trail.push(s.id); j.at = s.id; j.status = 'sortie'; j.dest = j.chart.edge;
    const w = new World(5, { mode: 'breakout', sortie: sortieDef(j), carry: j.carry }), gate = w.bk!.lane, L = Math.hypot(gate.x, gate.z);
    hold(w, 1);
    const stood = { ...w.patience! };
    w.ship.x = gate.x * (1 - 185 / L); w.ship.z = gate.z * (1 - 185 / L);
    hold(w, 90, () => !!w.comms);
    expect(w.comms?.def.id).toBe('calloway_last');
    return { w, gate, stood };
  };

  it('is across her way from the start, and the ship she fights is that one', () => {
    const { w, gate, stood } = met(), L = Math.hypot(gate.x, gate.z), nose = [Math.cos(stood.face), -Math.sin(stood.face)];
    expect(from(stood, gate)).toBeCloseTo(stands('l_wane'), 0);
    expect(from(stood, { x: 0, z: 0 })).toBeLessThan(L);
    expect(Math.abs((nose[0]! * gate.x + nose[1]! * gate.z) / L)).toBeLessThan(0.15);
    expect(from(w.patience!, stood)).toBeLessThan(1);
    expect(w.answer('fight')).toBe(true);
    hold(w, 12, () => !!w.command.boss);
    // one ship, never two of her: it turns to fight from where it was parked
    expect(w.patience).toBeNull();
    expect(from(w.command.boss!, stood)).toBeLessThan(40);
  });

  it('moves out of the way if she’s been talked round, and stays to see it open', () => {
    const { w, gate, stood } = met(['calloway_turned']);
    expect(w.answer('stand')).toBe(true);
    hold(w, 20);
    expect(w.command.boss).toBeNull();
    expect(w.patience?.label).toBe('The Patience · standing aside');
    // (no threat now: no red pointer at the edge of the screen, and a plain name over it)
    expect(w.patience?.aside).toBe(true);
    expect(from(w.patience!, stood)).toBeGreaterThan(40);
    expect(from(w.patience!, gate)).toBeGreaterThan(100);
  });
});

describe('the Governor, at the last gate', () => {
  const card = (flags: string[]) => finaleCard(newDossier(), { caught: 0, beaten: 0 }, flags);

  it('remembers what Juno told her at the last two', () => {
    expect(card([]).text).toContain('We’ve never met face to face');
    expect(card(['calloway_asked', 'field_dropped']).text).toContain('I knew where you’d end up');
    const told = card(['calloway_asked', 'field_dropped', 'calloway_tolled', 'calloway_varo']);
    expect(told.text).toContain('I said I’d be here, Juno.');
    expect(told.text).toContain('I looked up your twelve ships.');
    expect(told.cargo).toContain('3 times');
    // she only looked because she was told
    expect(card(['calloway_tolled', 'sam_tip']).text).not.toContain('twelve ships');
    // (and if she has been talked round, it is why)
    expect(card(['calloway_tolled', 'calloway_varo', 'calloway_turned']).text).toContain('They’re in the log, every one. My guns are cold.');
  });

  it('has a bad left engine, if Sam had the minute to say so', () => {
    const hunt = { caught: 1, beaten: 0 }, hp = (flags: string[], finale = true) => nemesis(newDossier(), hunt, { finale, offer: null, flags }).hp;
    expect(hp(['sam_tip'])).toBeCloseTo(hp([]) * SAM_TIP, 1);
    expect(hp(['sam_tip'], false)).toBe(hp([], false));
    const fight = (flags: string[]) => card(flags).choices.find((c) => c.id === 'fight')!.hint;
    expect(fight(['sam_tip'])).toContain('with a bad left engine');
    expect(fight([])).not.toContain('engine');
  });
});
