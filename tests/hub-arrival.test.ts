import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { HUBS, meetAt } from '../src/content/hubs';
import { sortieDef } from '../src/sim/journey';
import { journeyAtHub } from '../src/sim/skip';
import { World } from '../src/sim/world';
import { FLOOR, weightOf } from '../src/sim/floor';
import { storyTarget } from '../src/sim/guide';
import { relayKey } from '../src/sim/breakout';

// Flying into a hub system (owner, 5 December 2026: "bombarded with messages… makes 0 sense directly after flying in"): its story
// waits at a meeting point well out from the arrival, no job call rings before she has met it, and its lines come spread out.

const NO = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' } as const;

function halden(): World {
  const j = journeyAtHub(7, undefined, 'halden');
  j.status = 'sortie';
  return new World(11, { mode: 'breakout', sortie: { ...sortieDef(j), pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, blockade: false, place: null, thren: 0, calloway: Infinity }, carry: j.carry });
}

/** Dock at the fuel dock, and hear Adam Brook on the way out. */
function restock(w: World): void {
  const p = w.bk!.port!;
  w.ship.x = p.x; w.ship.z = p.z; w.ship.vx = w.ship.vz = 0;
  for (let i = 0; i < 3 / STEP && w.phase !== 'dock'; i++) { w.ship.invuln = 99; w.step(STEP, NO); }
  expect(w.phase).toBe('dock');
  const b = w.berthDue()!;
  expect(b.id).toBe('halden_dock');
  w.berthSeen(b.id);
  expect(w.phase).toBe('play');
  // she flies back out of the dock's reach
  w.ship.x = 0; w.ship.z = 0;
  for (let i = 0; i < 1 / STEP; i++) { w.ship.invuln = 99; w.step(STEP, NO); }
  expect(Math.hypot(w.bk!.port!.x, w.bk!.port!.z)).toBeGreaterThan(500);
}

describe('flying into a hub system', () => {
  it('opens Halden’s Reach at the fuel dock: Ilse is not on the scope until the dock has sent her there', () => {
    const w = halden();
    for (let i = 0; i < 20 / STEP; i++) { w.ship.invuln = 99; w.step(STEP, NO); }
    expect(w.storyPlace).toBeNull();
    expect(w.gateWhy).toBe('meet Adam Brook at the fuel dock first');
    // the objective leads to the dock, not the gate
    const lead = storyTarget(w)!;
    expect(lead.kind).toBe('port');
    expect(lead.name).toBe('Kellern Fuel Dock');
    restock(w);
    expect(w.flags.has('ilse_lead')).toBe(true);
    for (let i = 0; i < 2 / STEP; i++) { w.ship.invuln = 99; w.step(STEP, NO); }
    expect(w.storyPlace!.def.id).toBe('hr_skiff');
    expect(w.gateWhy).toBe('take the hospice its medicine first');
    // she says who she is as Juno comes up on her skiff, at the end of Brook's crate run (1 January 2027: it was a call at the dock)
    const sp = w.storyPlace!;
    w.ship.x = sp.x - 300; w.ship.z = sp.z; w.ship.vx = w.ship.vz = 0;
    let heard = false;
    for (let i = 0; i < 12 / STEP && !heard; i++) { w.ship.invuln = 99; w.step(STEP, NO); heard = w.floor.log.some((l) => l.id === 'cue_hr_ilse'); }
    expect(heard).toBe(true);
  });

  it('has Ilse wait at the meeting point, well out, until she comes near', () => {
    const w = halden();
    restock(w);
    for (let i = 0; i < 30 / STEP; i++) { w.ship.invuln = 99; w.step(STEP, NO); }
    const sp = w.storyPlace!, m = meetAt(HUBS.halden!, w.bk!);
    expect(sp.def.id).toBe('hr_skiff');
    expect(Math.hypot(sp.x - m.x, sp.z - m.z)).toBeLessThan(1);
    expect(Math.hypot(m.x, m.z)).toBeGreaterThan(800);
  });

  it('tells the story as she flies it: no call before she has met it, and its lines spread out', () => {
    const w = halden();
    restock(w);
    const from = w.runTime;
    const cards: Array<[number, string]> = [], voices: number[] = [];
    let met = Infinity;
    for (let i = 0; i < 160 / STEP; i++) {
      const open = w.comms ?? w.call;
      if (open) { if (cards[cards.length - 1]?.[1] !== open.def.id) cards.push([w.runTime, open.def.id]); w.answer(open.def.choices[0]!.id); }
      const sp = w.storyPlace;
      // she flies to the meeting point at a steady clip
      if (sp && !w.flags.has('ilse_met')) { const dx = sp.x - w.ship.x, dz = sp.z - w.ship.z, d = Math.hypot(dx, dz); if (d > 5) { w.ship.x += (dx / d) * Math.min(d, 0.6); w.ship.z += (dz / d) * Math.min(d, 0.6); } }
      if (w.flags.has('ilse_met') && met === Infinity) met = w.runTime;
      w.ship.invuln = 99;
      w.step(STEP, NO);
      for (const e of w.floor.log.slice(-1)) if (e.kind === 'voice' && !e.reply && !voices.includes(e.t)) voices.push(e.t);
    }
    expect(met - from).toBeGreaterThan(20);
    expect(cards[0]?.[1]).toBe('story_order');
    for (let k = 1; k < voices.length; k++) if (voices[k]! - voices[k - 1]! < FLOOR.spaced - 0.1) {
      // only a hand-over's cue, the next turn of a conversation, or the answer to what she just did, may follow closely
      const entry = w.floor.log.find((l) => l.t === voices[k])!, id = entry.id;
      expect(!!entry.close || id.startsWith('cue_') || id.startsWith('scene_') || id.startsWith('radio_') || weightOf({ type: 'ping', id, from: '', text: '' } as never) === 'minor').toBe(true);
    }
  });
});

describe('a hub answers what she did where she did it', () => {
  // owner, 11 December 2026: Ilse's call came about 25 s after Kellern's dock, only once she had flown out of its area. Since 1 January 2027
  // Brook's crate is what lies between them, and Ilse waits: at the dock she has nothing to say
  it('Ilse keeps quiet while she is still at the fuel dock, with the crate still to run', () => {
    const w = halden();
    const p = w.bk!.port!;
    // (past the arrival's quiet first)
    for (let i = 0; i < 12 / STEP; i++) { w.ship.invuln = 99; w.step(STEP, NO); }
    w.ship.x = p.x; w.ship.z = p.z; w.ship.vx = w.ship.vz = 0;
    for (let i = 0; i < 3 / STEP && w.phase !== 'dock'; i++) { w.ship.invuln = 99; w.step(STEP, NO); }
    w.berthSeen(w.berthDue()!.id);
    const from = w.runTime;
    let heard = Infinity;
    for (let i = 0; i < 20 / STEP && heard === Infinity; i++) {
      w.ship.invuln = 99; w.ship.x = p.x + 30; w.ship.z = p.z; w.ship.vx = w.ship.vz = 0;
      w.step(STEP, NO);
      if (w.events.some((e) => e.type === 'ping' && e.id === 'cue_hr_ilse')) heard = w.runTime;
      w.events.length = 0;
    }
    expect(heard - from).toBe(Infinity);
    expect(w.stage?.def.id).toBe('crate');
  });
});

describe('the first living Thren', () => {
  // nobody has to tell her what she can see (owner, 1 January 2027): the shimmer is there, and the evidence screen has it
  it('she passes the far shimmer on the way from the fuel dock to Ilse, before the order is read, and nobody talks over it', () => {
    const w = halden();
    const p = w.bk!.port!, m = meetAt(HUBS.halden!, w.bk!);
    for (let i = 0; i < 12 / STEP; i++) { w.ship.invuln = 99; w.step(STEP, NO); }
    w.ship.x = p.x; w.ship.z = p.z; w.ship.vx = w.ship.vz = 0;
    for (let i = 0; i < 3 / STEP && w.phase !== 'dock'; i++) { w.ship.invuln = 99; w.step(STEP, NO); }
    w.berthSeen(w.berthDue()!.id);
    // straight there at a cruise, as the pilot flies it
    const d = Math.hypot(m.x - p.x, m.z - p.z), n = Math.round(d / 27 / STEP);
    for (let i = 0; i < n + 20 / STEP && !w.comms; i++) {
      const f = Math.min(1, i / n);
      w.ship.x = p.x + (m.x - p.x) * f; w.ship.z = p.z + (m.z - p.z) * f; w.ship.vx = w.ship.vz = 0; w.ship.invuln = 99;
      w.step(STEP, NO);
    }
    expect(w.comms?.def.id).toBe('story_order');
    expect(w.floor.log.some((l) => l.id.startsWith('resident_'))).toBe(false);
    expect(w.flags.has('clue_ghost')).toBe(true);
  });
});

describe('how far a hub system makes her fly', () => {
  // owner, 5 December 2026: "I don't think someone should ever need to fly over 20 km for an objective"
  it('keeps every place within 20 km of every other, and of the arrival', () => {
    for (const which of ['halden', 'kessel', 'belt'] as const) {
      const j = journeyAtHub(7, undefined, which);
      j.status = 'sortie';
      const w = new World(11, { mode: 'breakout', sortie: sortieDef(j), carry: j.carry });
      const b = w.bk!, hub = b.def.hub!;
      const pts: Array<{ x: number; z: number }> = [{ x: 0, z: 0 }, b.lane, meetAt(hub, b), ...(b.port ? [b.port] : []), ...(b.areas ?? []), ...w.seenPlaces()];
      let far = 0;
      for (const p of pts) for (const q of pts) far = Math.max(far, Math.hypot(p.x - q.x, p.z - q.z));
      expect(far, which).toBeLessThanOrEqual(2000);
      // and no place sits inside another's reach
      const areas = b.areas ?? [];
      for (const a of areas) for (const c of areas) if (a !== c) expect(Math.hypot(a.x - c.x, a.z - c.z), `${which} ${a.name}/${c.name}`).toBeGreaterThan(a.r + c.r);
      const m = meetAt(hub, b);
      for (const a of areas) expect(Math.hypot(a.x - m.x, a.z - m.z), `${which} meet/${a.name}`).toBeGreaterThan(a.r);
    }
  });
});

describe('a gate locked to her, not dead', () => {
  // owner, 5 December 2026: after the lockdown only government ships, and those who work for them, could pass
  it('lets a government ship through in front of her, and says why as it goes', () => {
    const w = halden();
    const L = w.bk!.lane, d = Math.hypot(L.x, L.z);
    w.ship.x = L.x - (L.x / d) * 400; w.ship.z = L.z - (L.z / d) * 400; w.ship.vx = w.ship.vz = 0;
    let jumped = 0;
    for (let i = 0; i < 60 / STEP; i++) {
      w.ship.invuln = 99; w.ship.vx = w.ship.vz = 0; w.step(STEP, NO);
      jumped += w.events.filter((e) => e.type === 'hullJumped').length; w.events.length = 0;
    }
    expect(w.govPassed).toBe(true);
    expect(jumped).toBe(2);
    expect(w.flags.has('gov_pass_seen')).toBe(true);
    // the gate itself is still locked to her
    expect(w.gateWhy).not.toBe('');
    // the gate says so as they go through, ahead of whoever was waiting to speak (25 December 2026: it was dropped at the first gate, and
    // came at four later ones)
    const said = w.floor.log.filter((l) => l.kind === 'voice');
    const gate = said.findIndex((l) => l.id === 'cue_gate_pass');
    expect(gate).toBeGreaterThanOrEqual(0);
    expect(said[gate]!.t).toBeLessThan(12);
  });

  it('says it once in the whole game: at a later gate she only sees it', () => {
    const w = halden();
    w.flags.add('gov_pass_seen');
    const L = w.bk!.lane, d = Math.hypot(L.x, L.z);
    w.ship.x = L.x - (L.x / d) * 400; w.ship.z = L.z - (L.z / d) * 400; w.ship.vx = w.ship.vz = 0;
    const words: string[] = [];
    for (let i = 0; i < 40 / STEP; i++) {
      w.ship.invuln = 99; w.ship.vx = w.ship.vz = 0; w.step(STEP, NO);
      for (const e of w.events) if (e.type === 'ping' && /gate_pass|gov_pass/.test(e.id)) words.push(e.text);
      w.events.length = 0;
    }
    expect(words).toEqual([]);
    expect(w.govPassed).toBe(true);
  });

  it('opens for everyone once she wakes it: the locals leave through it', () => {
    const w = halden();
    w.govPassed = true;
    w.flags.add(relayKey(w.bk!.def));
    let jumped = 0;
    for (let i = 0; i < 120 / STEP; i++) {
      w.ship.invuln = 99; w.step(STEP, NO);
      jumped += w.events.filter((e) => e.type === 'hullJumped').length; w.events.length = 0;
    }
    expect(jumped).toBe(3);
  });
});
