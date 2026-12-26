import { atPlace } from './paint';
import { describe, expect, it } from 'vitest';
import { relayOf } from '../src/sim/breakout';
import { STEP } from '../src/core/loop';
import { newJourney, sortieDef, type Journey } from '../src/sim/journey';
import { dueBeat } from '../src/sim/story';
import { regionOf } from '../src/sim/chart';
import { World } from '../src/sim/world';
import { FLOOR } from '../src/sim/floor';
import { WALL } from '../src/content/wall';
import { CARD_BY_ID } from '../src/sim/comms';

// Findings from the logged pilot flights through the Reach: the hub beat before any job, the Narrows scene never skipped,
// no Calloway offer at the Narrows, no Reach beat coming back later.

const NO = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' } as const;

function at(col: number, seed = 5): Journey {
  const j = newJourney(seed, false, 'road');
  const line = j.chart.systems.filter((s) => s.col >= 1 && s.col <= col).sort((a, b) => a.col - b.col);
  j.trail = [j.chart.home, ...line.map((s) => s.id)];
  j.at = line[line.length - 1]!.id;
  j.status = 'sortie';
  j.dest = null;
  j.carry.flags.push('archive_woke', 'brook_free', 'ilse_lead');
  j.carry.cyrite = 60;
  return j;
}

const quiet = (j: Journey) => ({ ...sortieDef(j), pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, situation: null, place: null, thren: 0, calloway: Infinity });

describe('the Reach, from the pilot flights', () => {
  it('Halden: Ilse comes before the job, and her order and name follow her card', () => {
    const j = at(3);
    const w = new World(7, { mode: 'breakout', sortie: quiet(j), carry: j.carry });
    const cards: string[] = [];
    for (let i = 0; i < 180 / STEP; i++) {
      atPlace(w);
      w.ship.invuln = 1;
      w.step(STEP, NO);
      for (const e of w.events) if (e.type === 'comms') cards.push(e.id);
      w.events.length = 0;
      const open = w.comms ?? w.call;
      if (open) w.answer(open.def.id === 'story_warden' ? 'hear' : open.def.choices[0]!.id);
    }
    // Ilse sends the order itself, her account beside it: no choice to make (the owner, 31 October 2026)
    // one card a stop: Ilse names Ada on the radio after the order (owner, 23 November 2026)
    expect(cards.slice(0, 2)).toEqual(['story_order']);
  });

  it('no Reach beat comes back as a missed one past the Narrows', () => {
    const j = at(7);
    const far = j.chart.systems.find((s) => regionOf(s) === 1 && s.kind !== 'gate');
    expect(far).toBeDefined();
    j.at = far!.id;
    j.trail.push(far!.id);
    j.carry.flags.push('brook_met');
    expect(dueBeat(j)).not.toBe('story_brook_arrest');
    expect(dueBeat(j)).not.toBe('story_warden');
  });

  it('the Narrows makes no offer', () => {
    expect(sortieDef(at(7)).nemesis.offer).toBeNull();
  });

  it('the Narrows gate lets her go as soon as the key is in (owner, 28 November 2026)', () => {
    const j = at(7);
    j.carry.fuel = 40;
    const w = new World(5, { mode: 'breakout', sortie: { ...quiet(j), blockade: false }, carry: j.carry });
    let jumpedAt = -1;
    for (let i = 0; i < 200 / STEP; i++) {
      if (i === 5) { w.ship.x = w.bk!.lane.x; w.ship.z = w.bk!.lane.z; }
      w.ship.invuln = 99;
      w.step(STEP, NO);
      w.events.length = 0;
      if (w.comms) w.answer(w.comms.def.choices[0]!.id);
      if (jumpedAt < 0 && w.bk!.jumpT >= 0) jumpedAt = w.runTime;
    }
    expect(jumpedAt).toBeGreaterThan(0);
  });
});

describe('arriving in a system on the road', () => {
  it('says the scan first, and pins a job only once its call has rung', () => {
    const k = at(5);
    const def = sortieDef(k);
    const v = new World(7, { mode: 'breakout', sortie: { ...def, pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, place: null, thren: 0, calloway: Infinity }, carry: k.carry });
    const order: string[] = [];
    for (let i = 0; i < 90 / STEP; i++) {
      v.step(STEP, NO);
      for (const e of v.events) {
        if (e.type === 'storyNotice' && e.headline === 'Scanning for transmissions') order.push('scan');
        if ((e.type === 'comms' || e.type === 'call') && e.id === v.stage?.def.card) order.push('call');
      }
      v.events.length = 0;
      if (v.stage?.onScope && !order.includes('pin')) order.push('pin');
      if (v.encounter?.id === 'scene' && !order.includes('marker')) order.push('marker');
      const open = v.comms ?? v.call;
      if (open && open.def.id !== v.stage?.def.card) v.answer(open.def.choices[0]!.id);
      else if (open) v.answer(open.def.choices[0]!.id);
    }
    expect(v.stage?.def.id).toBe('pirate_toll');
    expect(order.slice(0, 2)).toEqual(['scan', 'call']);
    expect(order.indexOf('marker')).toBeGreaterThan(order.indexOf('call'));
  });
});

describe('a road gate after the Warden key', () => {
  it('says the gate is open once it opens, never a resetting notice after it', () => {
    const j = at(14);
    j.carry.fuel = 40;
    const w = new World(5, { mode: 'breakout', sortie: { ...quiet(j), blockade: false }, carry: j.carry });
    const notices: string[] = [];
    for (let i = 0; i < 240 / STEP; i++) {
      // she wakes the relay herself (sim/uplink.ts): in its ring until it is awake, then at the gate
      const rl = relayOf(w.bk!);
      if (rl && w.uplink < 1) { w.ship.x = rl.x; w.ship.z = rl.z; w.ship.vx = w.ship.vz = 0; } else if (w.uplink >= 1 && i % 60 === 0) { w.ship.x = w.bk!.lane.x; w.ship.z = w.bk!.lane.z + 60; }
      w.ship.invuln = 99;
      w.step(STEP, NO);
      for (const e of w.events) if (e.type === 'storyNotice') notices.push(e.headline);
      w.events.length = 0;
      const open = w.comms ?? w.call;
      if (open) w.answer(open.def.choices[0]!.id);
      if (w.bk!.jumpT >= 0) break;
    }
    // (a Sentinel she forced: the key's notice says she bypassed it; owner, 7 December 2026)
    const key = notices.findIndex((n) => n === 'Ada’s key works' || n === 'Gate controls bypassed');
    expect(key).toBeGreaterThanOrEqual(0);
    // the key's own notice says the gate is open: the gate does not say it again a moment later (owner, 5 December 2026)
    const after = notices.slice(key + 1);
    expect(after).not.toContain('Jump Gate open');
    // "resetting" is told only if it is still true: once the gate is open, the waiting notice is replaced by the news
    expect(after).not.toContain('Jump Gate resetting');
  });

  it('says nothing but the scan, and opens nothing, while the arrival sweep plays', () => {
    const k = at(4);
    const v = new World(7, { mode: 'breakout', sortie: quiet(k), carry: k.carry });
    const said: Array<{ t: number; what: string }> = [];
    for (let i = 0; i < 30 / STEP; i++) {
      v.step(STEP, NO);
      for (const e of v.events) {
        if (e.type === 'storyNotice' || e.type === 'ping' || e.type === 'comms' || e.type === 'call') said.push({ t: v.runTime, what: e.type === 'storyNotice' ? e.headline : e.type });
      }
      v.events.length = 0;
      if (v.comms ?? v.call) { if (v.runTime < FLOOR.arrival) said.push({ t: v.runTime, what: 'card open' }); const o = (v.comms ?? v.call)!; v.answer(o.def.choices[0]!.id); }
    }
    const early = said.filter((x) => x.t < FLOOR.arrival);
    expect(early.map((x) => x.what)).toEqual(['Scanning for transmissions']);
    expect(said.some((x) => x.t >= FLOOR.arrival)).toBe(true);
  });
});

describe('waking a Sentinel (the uplink, plan "Reopen the spaceways")', () => {
  // (the owner's design, 6 December 2026: connect, convince, unlock; sim/relaywake.ts stepHearing, sim/hearing.ts)
  const hearing = (flags: string[]) => {
    const j = at(14);
    j.carry.fuel = 40;
    j.carry.flags.push(...flags);
    const w = new World(5, { mode: 'breakout', sortie: { ...quiet(j), blockade: false }, carry: j.carry });
    const rl = relayOf(w.bk!)!;
    const notices: string[] = [], cards: string[] = [];
    const step = (secs: number, x: number, z: number) => {
      for (let i = 0; i < Math.round(secs / STEP); i++) {
        w.ship.invuln = 99; w.ship.x = x; w.ship.z = z; w.ship.vx = w.ship.vz = 0;
        w.step(STEP, NO);
        for (const e of w.events) if (e.type === 'storyNotice') notices.push(e.headline);
        w.events.length = 0;
        const open = w.comms ?? w.call;
        if (open) { cards.push(open.def.id); w.answer(open.def.choices[0]!.id); }
      }
    };
    return { w, rl, notices, cards, step };
  };

  it('connects only in its ring, then hears her out; with nothing to show it calls Custody and she forces it under one wave', () => {
    const { w, rl, notices, cards, step } = hearing([]);
    const key = 'relay_' + w.bk!.def.script;
    // near the gate, on its far side from the Sentinel (outside its ring): nothing links, and the gate waits on it
    const L = w.bk!.lane;
    step(20, L.x + (L.x - rl.x) * 1.8, L.z + (L.z - rl.z) * 1.8);
    expect(w.sentinelPhase).toBe('connect');
    expect(w.uplinkShown).toBe(0);
    expect(w.gateWhy).toBe('reactivate the Sentinel');
    // 1. connect: about seven seconds holding close; the restrictions come off, the gate stays shut
    step(4, rl.x, rl.z);
    expect(w.uplinkShown).toBeGreaterThan(0.4);
    expect(w.uplinkShown).toBeLessThan(1);
    step(2, rl.x + 200, rl.z);
    const linked = w.uplinkShown;
    step(1, rl.x + 200, rl.z);
    expect(w.uplinkShown).toBeCloseTo(linked, 5);
    step(4, rl.x, rl.z);
    expect(notices.some((n) => n.endsWith(' is awake'))).toBe(true);
    expect(w.uplink).toBeLessThan(0.1);
    // 2. convince: its question; she shows what she has (nothing), and it doesn't add up
    expect(cards).toContain('sentinel_hear');
    expect(w.flags.has(key + '_forced')).toBe(true);
    expect(w.flags.has(key + '_trusted')).toBe(false);
    expect(w.bk!.heat).toBeGreaterThan(0.2);
    // 3B. the forced override: the attack is told before it lands, one wave about seven seconds in
    const before = w.aliens.length;
    step(5, rl.x, rl.z);
    expect(w.aliens.length).toBe(before);
    step(4, rl.x, rl.z);
    expect(notices.some((n) => n.endsWith(' called Custody'))).toBe(true);
    expect(w.aliens.length).toBeGreaterThan(before);
    const wave = w.aliens.length;
    // out of the ring it holds where it was; it never runs back
    const held = w.uplink;
    expect(held).toBeGreaterThan(0);
    step(5, rl.x + 200, rl.z);
    expect(w.uplink).toBeCloseTo(held, 5);
    // back in (a tether hunter in the wave drags the charge till it is driven off; content/waves.ts): about 27 s in all,
    // and the gate opens with the Sentinel locked out
    const hunters = (w as unknown as { relay: { hunters: Set<number> } }).relay.hunters;
    for (let i = w.aliens.length - 1; i >= 0; i--) if (hunters.has(w.aliens[i]!.id)) w.aliens.splice(i, 1);
    step(25, rl.x, rl.z);
    expect(w.uplink).toBe(1);
    step(10, rl.x, rl.z);
    expect(w.flags.has(key)).toBe(true);
    expect(notices.filter((n) => n === 'Custody’s here').length).toBe(1);
    expect(w.aliens.length).toBeLessThanOrEqual(wave);
    expect(w.sentinelForced).toBe(true);
    // and the lane is live again: hulls come through the gate
    step(10, rl.x, rl.z);
    expect(w.traffic?.arrived ?? 0).toBeGreaterThanOrEqual(2);
  });

  it('puts a ringing job call back for its question, and the job rings again after: nobody waits out a countdown', () => {
    const { w, rl } = hearing([]);
    const L = w.bk!.lane;
    for (let i = 0; i < Math.round(20 / STEP); i++) { w.ship.x = L.x + (L.x - rl.x) * 1.8; w.ship.z = L.z + (L.z - rl.z) * 1.8; w.step(STEP, NO); w.events.length = 0; if (w.comms ?? w.call) w.answer((w.comms ?? w.call)!.def.choices[0]!.id); }
    (w as unknown as { openCall(d: unknown): void }).openCall(CARD_BY_ID.sc_distance);
    let asked = -1;
    for (let i = 0; i < Math.round(12 / STEP); i++) {
      w.ship.invuln = 99; w.ship.x = rl.x; w.ship.z = rl.z; w.ship.vx = w.ship.vz = 0;
      w.step(STEP, NO); w.events.length = 0;
      expect(!!(w.comms && w.call)).toBe(false);
      if (w.comms && asked < 0) asked = w.runTime;
      if (w.comms) w.answer(w.comms.def.choices[0]!.id);
    }
    // the question came while the call's 30 s were still running, and the call was not counted as ignored
    expect(asked).toBeGreaterThan(0);
    expect(w.run.cards.some((c) => c.id === 'sc_distance' && c.choice === 'lapsed')).toBe(false);
  });

  it('believes her when she has found enough of the records, and opens the gate itself in about five seconds', () => {
    const { w, rl, notices, step } = hearing(WALL.map((r) => r.flag));
    const key = 'relay_' + w.bk!.def.script;
    step(10, rl.x + 300, rl.z);
    step(8, rl.x, rl.z);
    expect(w.flags.has(key + '_trusted')).toBe(true);
    // it opens wherever she is: no wave, no hold under fire
    step(6, rl.x + 400, rl.z);
    expect(w.uplink).toBe(1);
    expect((w as unknown as { relay: { waveHulls: Set<number> } }).relay.waveHulls.size).toBe(0);
    expect(notices).not.toContain('Custody’s here');
    expect(w.sentinelForced).toBe(false);
    // (told in their turn on the floor)
    step(20, rl.x + 400, rl.z);
    expect(notices.some((n) => n.endsWith(' is awake'))).toBe(true);
    expect(notices.some((n) => n.endsWith(' believes you'))).toBe(true);
    expect(notices.some((n) => n.endsWith(' called Custody'))).toBe(false);
  });
});
