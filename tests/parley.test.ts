import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { PARLEY_AT } from '../src/content/calloway';
import { ENDING_LINES, PARLEY_ID, ending, newDossier, parleyCard } from '../src/sim/calloway';
import { newJourney, sortieDef } from '../src/sim/journey';
import { stopAt } from '../src/sim/road';
import { World } from '../src/sim/world';

// The Threshold as a flown battle (fresh review plan, item 14): fight the Patience, and once she is burning
// Calloway asks for terms. Let her go, finish her, or let her hear Ada; Sam leaves with her pods either way.

const NO = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' } as const;
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

function threshold(flags: string[], told = 0): World {
  const j = newJourney(5, false, 'road');
  const all = j.chart.systems.filter((s) => s.kind !== 'home').sort((a, b) => a.col - b.col);
  const k = all.findIndex((s) => stopAt(j.chart, s)?.script === 'l_wane');
  const line = all.slice(0, k + 1);
  j.trail = [j.chart.home, ...line.map((s) => s.id)];
  j.at = line[line.length - 1]!.id;
  j.status = 'sortie';
  j.dest = j.chart.edge;
  j.calloway.told = told;
  j.carry.flags.push('archive_woke', 'ship_stolen', 'on_road', ...flags);
  const w = new World(17, { mode: 'breakout', sortie: { ...sortieDef(j), situation: null, place: null, notice: { ...sortieDef(j).notice, captain: null } }, carry: j.carry });
  w.cardNext = Infinity;
  w.bk!.nextPursuit = Infinity;
  return w;
}

/** Meet her at the gate, choose the fight, and fly until the Patience is on station. */
function battle(w: World): void {
  const b = w.bk!;
  w.ship.x = b.lane.x + 300; w.ship.z = b.lane.z;
  // (she gets the arrival's ten quiet seconds first, however near the gate she is)
  for (let i = 0; i < 60 * 12 && w.comms?.def.id !== 'calloway_last'; i++) { if (w.comms ?? w.call) w.answer((w.comms ?? w.call)!.def.choices[0]!.id); w.ship.invuln = 99; w.step(STEP, NO); }
  expect(w.comms?.def.id).toBe('calloway_last');
  expect(w.answer('fight')).toBe(true);
  for (let i = 0; i < 60 * 30 && !(w.command.state === 'fight' && !w.command.boss!.arriving); i++) {
    if (w.comms ?? w.call) w.answer((w.comms ?? w.call)!.def.choices[0]!.id);
    w.ship.invuln = 99; w.step(STEP, NO);
  }
  expect(w.command.boss?.name.startsWith('Calloway')).toBe(true);
}

const hit = (w: World, dmg: number) => {
  const b = w.command.boss!;
  (w as unknown as { hurtBoss(d: number, s: string, x: number, y: number, z: number): void }).hurtBoss(dmg, 'gun', b.x, b.y, b.z);
};

describe('the Threshold battle', () => {
  it('asks for terms once the Patience is burning, and not before', () => {
    const w = threshold([]);
    battle(w);
    const b = w.command.boss!;
    hit(w, b.maxHp * 0.3);
    expect(w.comms).toBeNull();
    hit(w, b.hp - b.maxHp * PARLEY_AT + 0.01);
    expect(w.comms?.def.id).toBe(PARLEY_ID);
  });

  it('lets her go: the Patience leaves with her wing, and Sam with her pods', () => {
    const w = threshold(['sam_taken']);
    battle(w);
    const b = w.command.boss!;
    hit(w, b.maxHp * (1 - PARLEY_AT) + 0.01);
    expect(w.comms?.def.text).toContain('Sam’s with them');
    expect(w.answer('spare')).toBe(true);
    expect(w.flags.has('sam_freed')).toBe(true);
    expect(w.flags.has('calloway_spared')).toBe(true);
    expect(b.leaving).toBe(true);
    // she can no longer be hurt, and is gone in time
    const hp = b.hp;
    hit(w, 5);
    expect(b.hp).toBe(hp);
    for (let i = 0; i < 60 * 20 && w.command.boss; i++) { w.ship.invuln = 99; w.step(STEP, NO); }
    expect(w.command.boss).toBeNull();
  });

  it('finishing her still frees Sam', () => {
    const w = threshold(['sam_taken']);
    battle(w);
    const b = w.command.boss!;
    hit(w, b.maxHp * (1 - PARLEY_AT) + 0.01);
    expect(w.answer('finish')).toBe(true);
    expect(w.flags.has('sam_freed')).toBe(false);
    for (let i = 0; i < 40 && w.command.boss === b; i++) hit(w, b.maxHp);
    expect(w.flags.has('sam_freed')).toBe(true);
  });
});

describe('her terms', () => {
  it('offers Ada only to a pilot who has told her the truth, and stays within the caps', () => {
    expect(parleyCard(newDossier()).choices.map((c) => c.id)).toEqual(['spare', 'finish']);
    const card = parleyCard({ ...newDossier(), told: 2 }, ['sam_taken']);
    expect(card.choices.map((c) => c.id)).toEqual(['spare', 'archive', 'finish']);
    expect(words(card.text)).toBeLessThanOrEqual(50);
    expect(words(card.title)).toBeLessThanOrEqual(7);
    for (const c of card.choices) {
      expect(words(c.label)).toBeLessThanOrEqual(8);
      expect(words(c.hint ?? '')).toBeLessThanOrEqual(19);
      expect(words(c.win.text)).toBeLessThanOrEqual(16);
      if (c.lose) expect(words(c.lose.text)).toBeLessThanOrEqual(13);
    }
  });

  it('decides how the last meeting ended', () => {
    const a = (id: string, choice: string, won = true) => ({ id, choice, won, t: 60 });
    expect(ending([a('calloway_last', 'fight'), a(PARLEY_ID, 'spare')], false)).toBe('spared');
    expect(ending([a('calloway_last', 'remind')], false)).toBe('yielded');
    expect(ending([a('calloway_last', 'fight'), a(PARLEY_ID, 'archive')], false)).toBe('turned');
    expect(ending([a('calloway_last', 'fight'), a(PARLEY_ID, 'archive', false)], true)).toBe('beaten');
    expect(ending([a('calloway_last', 'fight'), a(PARLEY_ID, 'finish')], true)).toBe('beaten');
    expect(ENDING_LINES.spared).toBeTruthy();
  });
});
