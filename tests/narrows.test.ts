import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { relayOf } from '../src/sim/breakout';
import { newJourney, sortieDef } from '../src/sim/journey';
import { World } from '../src/sim/world';
import { SCRIPT } from '../src/content/script';
import { CARDS } from '../src/content/cards';
import { pursuerOf } from '../src/sim/course';
import { ALIEN_TYPES } from '../src/sim/enemies';
import { PATIENCE_BEYOND, PATIENCE_SIDE, spawnPatience, stepPatience } from '../src/sim/narrows';

// The Narrows on the road: approach, handshake, the note, the answer and the way on, in that order.

const NO_INPUT = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' } as const;

/** A road journey standing at the Narrows, the gate out of the Reach. */
function narrows(seed = 5) {
  const j = newJourney(seed, false, 'road');
  const line = j.chart.systems.filter((s) => s.col >= 1 && s.col <= 7).sort((a, b) => a.col - b.col);
  j.trail = [j.chart.home, ...line.map((s) => s.id)];
  j.at = line[line.length - 1]!.id;
  j.status = 'sortie';
  j.dest = null;
  j.carry.flags.push('archive_woke', 'brook_free');
  return j;
}

describe('the Narrows', () => {
  it('is the road’s gate, locked by Custody, with a mast off the ring and no checkpoint card', () => {
    const j = narrows();
    const def = sortieDef(j);
    expect(def.kind).toBe('gate');
    expect(def.script).toBe('narrows');
    expect(def.blockade).toBe(false);
    expect(def.checkpoint).toBeUndefined();
    expect(SCRIPT.filter((r) => r.stop === 'narrows').length).toBeGreaterThan(10);
  });

  /** Flies the stop: the ship is put 1.5 km from the mast after 20 s (the mast stands about 1 km off the ring), and answers the Patience with `answer`. */
  function play(seed: number, answer = 'name', secs = 300) {
    const j = narrows();
    const def = { ...sortieDef(j), pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, situation: null, place: null, thren: 0, calloway: Infinity };
    const w = new World(seed, { mode: 'breakout', sortie: def, carry: j.carry });
    const log: string[] = [];
    const seen = { down: -1, open: -1, held: false, hulls: 0, fleeing: 0, after: 0, read: false, lockedAtGate: '' };
    for (let i = 0; i < Math.round(secs / STEP); i++) {
      const r = relayOf(w.bk!)!;
      if (i === Math.round(12 / STEP)) seen.lockedAtGate = w.gateWhy;
      if (i === Math.round(20 / STEP)) { expect(w.flags.has('relay_broadcast')).toBe(false); w.ship.x = r.x - 150; w.ship.z = r.z; }
      w.ship.invuln = 99;
      w.step(STEP, NO_INPUT);
      for (const e of w.events) {
        if (e.type === 'comms') log.push(`card:${e.id}`);
        if (e.type === 'storyNotice') log.push(`notice:${e.headline}`);
        if (e.type === 'ping') log.push(`say:${e.text.slice(1, 14)}`);
      }
      w.events.length = 0;
      if (w.fieldDown && seen.down < 0) { seen.down = w.runTime; seen.hulls = w.aliens.filter((a) => a.faction === 'custody' && !a.ward).length; }
      if (w.fieldDown) seen.held = seen.held || w.gateWhy === 'the gate is rebooting';
      if (seen.open < 0 && w.flags.has('narrows_gate_open')) seen.open = w.runTime;
      if (w.comms?.def.id === 'story_calloway_narrows') w.answer(answer);
      else if (w.comms) w.answer(w.comms.def.choices[0]!.id);
      if (w.flags.has('calloway_asked') && !seen.read) {
        // a second on, once the world has read her answer
        seen.read = true;
        for (let k = 0; k < Math.round(1 / STEP); k++) { w.step(STEP, NO_INPUT); w.events.length = 0; }
        seen.after = w.aliens.filter((a) => a.faction === 'custody' && !a.ward && !a.fleeing).length;
        // a hull leaving on its own (a lancer's time up, a scout's four runs flown) is not her answer's doing
        seen.fleeing = w.aliens.filter((a) => a.faction === 'custody' && !a.ward && a.fleeing && !(ALIEN_TYPES[a.kind].ttl > 0 && a.ttl <= 0) && a.runs < 4).length;
      }
    }
    return { w, log, seen };
  }

  const ORDER = ['say:Inspector Ash', 'say:Juno, your gr', 'notice:Warden key accepted', 'card:warden_note_1', 'say:That gate was', 'card:story_calloway_narrows', 'say:Kind Regard', 'notice:Signal lost'];
  const inOrder = (log: string[]) => {
    const at = (s: string) => log.findIndex((l) => l.startsWith(s));
    for (const o of ORDER) expect(at(o), `${o} in ${log.join(' | ')}`).toBeGreaterThanOrEqual(0);
    // the radio and the notices are two channels (sim/floor.ts): each keeps its order round the cards, and a line may pass a notice
    for (const ch of ['say:', 'notice:']) {
      const idx = ORDER.filter((o) => o.startsWith(ch) || o.startsWith('card:')).map(at);
      expect([...idx].sort((a, b) => a - b)).toEqual(idx);
    }
  };

  it('plays one scene in order: locked, the key, the gate open, the Patience, the way out', () => {
    const { w, log, seen } = play(7);
    inOrder(log);
    // the stop's own line is the jump's title card's, not a notice under it
    expect(w.arrivalLine?.reason).toBeTruthy();
    expect(seen.lockedAtGate).toBe('locked by Custody');
    expect(w.flags.has('relay_broadcast')).toBe(true);
    expect(w.flags.has('sam_silent')).toBe(true);
    expect(pursuerOf([...w.flags])).toBe('calloway');
    // no checkpoint card, and the gate's old "holding" notice never repeats the reboot's own
    expect(log.some((l) => l === 'card:narrows_checkpoint' || l === 'card:checkpoint')).toBe(false);
    expect(log.slice(log.indexOf('notice:Warden key accepted')).filter((l) => l === 'notice:Jump Gate holding')).toEqual([]);
  }, 60000);

  it('opens the gate the moment the key is in, and the blockade comes (owner, 28 November 2026)', () => {
    const { w, seen } = play(3);
    expect(seen.down).toBeGreaterThan(0);
    expect(seen.hulls).toBeGreaterThanOrEqual(3);
    // open with the key: nothing more to wait for
    expect(w.flags.has('narrows_gate_open')).toBe(true);
    expect(seen.open - seen.down).toBeLessThan(1);
    expect(w.flags.has('ashgrove_met')).toBe(true);
  }, 60000);

  it('never bargains at the Narrows: whatever Juno answers, the pickets stay on her', () => {
    for (const answer of ['name', 'ask', 'cut']) {
      const { w, seen } = play(4, answer, 150);
      expect(seen.fleeing, answer).toBe(0);
      expect(seen.after, answer).toBeGreaterThan(0);
      expect(w.flags.has('calloway_asked')).toBe(true);
    }
    const card = CARDS.find((c) => c.id === 'story_calloway_narrows')!;
    for (const c of card.choices) {
      expect(c.win.hunt ?? 0, c.id).toBe(0);
      expect(c.win.calm, c.id).toBeUndefined();
      expect(c.win.blockade, c.id).toBeUndefined();
    }
  }, 90000);

  it('brings the Patience into sight off the gate’s flank as she calls, outside the fight', () => {
    const { w } = play(7, 'name', 150);
    const p = w.patience!;
    expect(p).toBeTruthy();
    // it has come in to its hold, off the gate's side, not on top of it
    expect(Math.hypot(p.x - p.hx, p.z - p.hz)).toBeLessThan(1);
    const g = w.bk!.lane, off = Math.hypot(p.x - g.x, p.z - g.z);
    expect(off).toBeGreaterThan(PATIENCE_SIDE * 0.9);
    expect(off).toBeLessThan(PATIENCE_SIDE + PATIENCE_BEYOND + 1);
    // nose on the Wayward, give or take its slow turn
    const want = Math.atan2(-(w.ship.z - p.z), w.ship.x - p.x);
    expect(Math.abs(Math.atan2(Math.sin(want - p.face), Math.cos(want - p.face)))).toBeLessThan(0.8);
    // no hull of the fight: nothing can target it, and the blockade is the Kind Regard's
    expect(w.aliens.some((a) => Math.hypot(a.x - p.x, a.z - p.z) < 1)).toBe(false);
  }, 60000);

  it('has no Patience in sight for a journey that reaches the Narrows with the note already read', () => {
    const j = narrows();
    j.carry.flags.push('warden_note_1', 'relay_narrows', 'relay_broadcast', 'clue_relay_answered');
    const w = new World(1, { mode: 'breakout', sortie: { ...sortieDef(j), pace: { first: 1e9, calm: 1e9 } }, carry: j.carry });
    for (let i = 0; i < Math.round(5 / STEP); i++) { w.step(STEP, NO_INPUT); w.events.length = 0; }
    expect(w.patience).toBeNull();
  });

  it('comes in from the side away from her heading, never across her bow', () => {
    for (const heading of [0, 1, 2, 3, 4, 5]) {
      const gate = { x: 300, z: 0 }, ship = { x: 0, z: 0, heading };
      const p = spawnPatience(gate, ship);
      // her forward and the Patience's offset from the line point opposite ways (or she flies straight down it)
      const fz = -Math.sin(heading);
      expect(fz * p.hz, `heading ${heading}`).toBeLessThanOrEqual(1e-9);
      const q = { ...p };
      for (let i = 0; i < 60 * 30; i++) stepPatience(q, ship, 1 / 60);
      expect(Math.hypot(q.x - q.hx, q.z - q.hz)).toBeLessThan(1);
    }
  });

  it('opens at once for a journey that reaches the Narrows with the note already read', () => {
    const j = narrows();
    j.carry.flags.push('warden_note_1', 'relay_narrows', 'relay_broadcast', 'clue_relay_answered');
    const w = new World(1, { mode: 'breakout', sortie: { ...sortieDef(j), pace: { first: 1e9, calm: 1e9 } }, carry: j.carry });
    for (let i = 0; i < Math.round(5 / STEP); i++) { w.step(STEP, NO_INPUT); w.events.length = 0; }
    expect(w.fieldDown).toBe(false);
    expect(w.aliens.filter((a) => a.faction === 'custody' && !a.ward).length).toBe(0);
  });

  it('never opens the Patience’s card before the note, even if the sortie asks for the beat', () => {
    const j = narrows();
    expect(sortieDef(j).story).toBeNull();
  });

  it('opens Ada’s note at the Sentinel even in a fight, so the gate still reboots', () => {
    // the road pilot (22 November 2026): the pursuit caught her at the Narrows, the note waited for a calm that never came
    const j = narrows();
    const def = { ...sortieDef(j), pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, situation: null, place: null, thren: 0, calloway: Infinity };
    const w = new World(7, { mode: 'breakout', sortie: def, carry: j.carry });
    let note = false;
    for (let i = 0; i < Math.round(60 / STEP) && !note; i++) {
      if (i === Math.round(20 / STEP)) { const r = relayOf(w.bk!)!; w.ship.x = r.x - 150; w.ship.z = r.z; }
      // a raider stays on her the whole time
      if (i >= Math.round(20 / STEP) && !w.aliens.some((a) => a.faction !== 'custody' && !a.ward)) w.spawnHostile('raptor', { x: w.ship.x + 30, y: 0, z: w.ship.z });
      w.ship.invuln = 99;
      w.step(STEP, NO_INPUT);
      if (w.comms?.def.id === 'warden_note_1') note = true;
      else if (w.comms) w.answer(w.comms.def.choices[0]!.id);
    }
    expect(note).toBe(true);
  }, 60000);
});
