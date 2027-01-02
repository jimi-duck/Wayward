import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { newJourney, sortieDef } from '../src/sim/journey';
import { World } from '../src/sim/world';
import { relayOf, splitMasts } from '../src/sim/breakout';
import { FLOOR } from '../src/sim/floor';
import { CHORUS_MAX, GIVEN_R, HUNGRY_FEED, STARVED, UPLINK_R, HUB_FORCED, HUB_TRUSTED } from '../src/sim/uplink';
import { LAST_CALL } from '../src/content/calloway';

// The legs' relays (spaceways plan, step 6): the Marches. Kessel Hold gains a relay that the moot's crews wake if it stood with her
// (given); the Rift's stands still (its adrift twist was retired 6 December 2026).

const NO = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' } as const;

function stop(script: string, flags: string[] = []): World {
  const n = newJourney(5, false, 'road').chart.systems.length;
  for (let i = 1; i < n; i++) {
    const j = newJourney(5, false, 'road');
    const l = [...j.chart.systems].sort((a, b) => a.col - b.col);
    j.trail = l.slice(0, i + 1).map((x) => x.id); j.at = l[i]!.id; j.status = 'sortie'; j.dest = null;
    if (sortieDef(j).script !== script) continue;
    j.carry.flags.push('archive_woke', 'ship_stolen', 'on_road', 'lock_lifted', 'dead_gate_seen', ...flags);
    return new World(5, { mode: 'breakout', sortie: { ...sortieDef(j), blockade: false, checkpoint: undefined, standoff: undefined, pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, situation: null, place: null, thren: 0, calloway: Infinity }, carry: j.carry });
  }
  throw new Error(`no stop ${script}`);
}

/** Hold her at an offset from the relay (where it is now) for a while, answering what comes and clearing hostiles. */
function hold(w: World, secs: number, dx: number, dz: number): void {
  for (let i = 0; i < Math.round(secs / STEP); i++) {
    const m = relayOf(w.bk!)!;
    w.ship.invuln = 99; w.ship.x = m.x + dx; w.ship.z = m.z + dz; w.ship.vx = w.ship.vz = 0;
    for (let k = w.aliens.length - 1; k >= 0; k--) if (!w.aliens[k]!.ward) w.aliens.splice(k, 1);
    w.step(STEP, NO);
    w.events.length = 0;
    const open = w.comms ?? w.call;
    if (open) w.answer(open.def.choices[0]!.id);
  }
}

describe('the Marches’ Sentinels', () => {
  it('Kessel Hold hears her like every hub; the Rift\'s stands still like every other', () => {
    expect(stop('m_kessel').bk!.def.twist).toBeUndefined();
    expect(stop('m_kessel').bk!.def.relay).toBe(true);
    expect(stop('rift').bk!.def.twist).toBeUndefined();
    const w = stop('rift');
    hold(w, FLOOR.arrival + 0.5, -300, 0);
    const a = relayOf(w.bk!)!;
    hold(w, 20, -20, 0);
    const b = relayOf(w.bk!)!;
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.01);
  });

  it('Kessel Hold: the council behind her or not, nobody wakes it for her: it waits for her key', () => {
    const off = (UPLINK_R + GIVEN_R) / 2;
    for (const [flags, runs] of [[['pact_holdfast'], false], [[], false]] as const) {
      const w = stop('m_kessel', [...flags]);
      hold(w, FLOOR.arrival + 0.5, -400, 0);
      const was = w.uplink;
      hold(w, 10, -off, 0);
      expect(w.uplink > was, `pact ${flags.length}`).toBe(runs);
    }
  });
});

describe('the Belt’s Sentinels', () => {
  it('Kessler’s Wreck has a Sentinel, the Scrapgate a split one', () => {
    expect(stop('b_kessler').bk!.def.relay).toBe(true);
    expect(stop('scrapgate').bk!.def.twist).toBe('split');
  });

  it('the Scrapgate: three masts, one a stage, each marked in turn, and the gate opens on the third', () => {
    const w = stop('scrapgate');
    hold(w, FLOOR.arrival + 0.5, -300, 0);
    const masts = splitMasts(w.bk!);
    expect(masts.length).toBe(3);
    const seen: Array<{ x: number; z: number }> = [];
    for (let i = 0; i < 3; i++) {
      const m = relayOf(w.bk!)!;
      expect(Math.hypot(m.x - masts[i]!.x, m.z - masts[i]!.z)).toBeLessThan(0.01);
      seen.push(m);
      // a stage at this mast
      for (let k = 0; k < 40 && (w.bk!.split ?? 0) <= i && !w.flags.has('relay_scrapgate'); k++) hold(w, 0.5, -15, 0);
    }
    expect(w.flags.has('relay_scrapgate') || w.uplink >= 1).toBe(true);
    // far apart: she flies between them
    expect(Math.hypot(seen[0]!.x - seen[1]!.x, seen[0]!.z - seen[1]!.z)).toBeGreaterThan(100);
    hold(w, 4, -15, 0);
    expect(w.flags.has('relay_scrapgate')).toBe(true);
  });
});

describe('the Drift Deep’s Sentinel', () => {
  it('Lantern Mile: static bursts on a cycle hold the charge, and it runs between them', () => {
    const w = stop('d_lantern');
    expect(w.bk!.def.twist).toBe('jammed');
    hold(w, FLOOR.arrival + 0.5, -300, 0);
    let ran = 0, held = 0, arcs = 0;
    for (let i = 0; i < Math.round(28 / STEP); i++) {
      const before = w.uplink, jam = w.jammed;
      const m = relayOf(w.bk!)!;
      w.ship.invuln = 99; w.ship.x = m.x - 15; w.ship.z = m.z; w.ship.vx = w.ship.vz = 0;
      for (let k = w.aliens.length - 1; k >= 0; k--) if (!w.aliens[k]!.ward) w.aliens.splice(k, 1);
      w.step(STEP, NO);
      arcs += w.events.filter((e) => e.type === 'arc').length;
      w.events.length = 0;
      const open = w.comms ?? w.call; if (open) w.answer(open.def.choices[0]!.id);
      if (w.phase !== 'play' || w.uplink >= 1) continue;
      if (jam && w.jammed) { expect(w.uplink).toBe(before); held++; } else if (!jam && !w.jammed && w.uplink > before) ran++;
    }
    expect(held).toBeGreaterThan(60);
    expect(ran).toBeGreaterThan(60);
    expect(arcs).toBeGreaterThan(3);
  });
});

describe('the Breaker Yards’ Sentinel', () => {
  it('Keelberth: the core drinks her Cyrite as it charges, and starves when she has none', () => {
    const w = stop('y_keel', ['relay_y_keel_forced']);
    expect(w.bk!.def.twist).toBe('hungry');
    hold(w, FLOOR.arrival + 0.5, -300, 0);
    w.cyrite = 30;
    const f0 = w.cyrite, u0 = w.uplink;
    hold(w, 6, -15, 0);
    expect(w.uplink).toBeGreaterThan(u0);
    expect(w.cyrite).toBeLessThan(f0);
    expect(f0 - w.cyrite).toBeCloseTo((w.uplink - u0) * HUNGRY_FEED, 3);
    // dry: the charge waits and the HUD asks her to feed it
    w.cyrite = 0;
    const held = w.uplink;
    hold(w, 3, -15, 0);
    expect(w.uplink).toBe(held);
    expect(w.uplinkBlock).toBe(STARVED);
    w.cyrite = 30;
    hold(w, 2, -15, 0);
    expect(w.uplink).toBeGreaterThan(held);
  });
});

describe('the Free Ports’ Sentinel', () => {
  /** Hold her near the mast, answering the pier's card with `pick`; other cards with their first answer. */
  function near(w: World, secs: number, pick: string): boolean {
    let asked = false;
    for (let i = 0; i < Math.round(secs / STEP); i++) {
      const m = relayOf(w.bk!)!;
      w.ship.invuln = 99; w.ship.x = m.x - 15; w.ship.z = m.z; w.ship.vx = w.ship.vz = 0;
      for (let k = w.aliens.length - 1; k >= 0; k--) if (!w.aliens[k]!.ward) w.aliens.splice(k, 1);
      w.step(STEP, NO); w.events.length = 0;
      if (w.comms?.def.id === 'story_mirren_relay') { asked = true; w.answer(pick); continue; }
      const open = w.comms ?? w.call; if (open) w.answer(open.def.choices[0]!.id);
    }
    return asked;
  }

  it('Mirren’s Pier: the locals ask her to leave it dark; woken, the gate opens on her key', () => {
    const w = stop('f_mirren', ['frag_witnesses', 'forty_held']);
    expect(w.bk!.def.twist).toBe('refused');
    hold(w, FLOOR.arrival + 0.5, -400, 0);
    expect(w.uplinkBlock).toBe('Hear the locals out first');
    expect(near(w, 60, 'wake')).toBe(true);
    expect(w.flags.has('relay_f_mirren')).toBe(true);
  });

  it('Mirren’s Pier: left dark, no Sentinel to wake, the long way costs jump fluid, and the gate does not wait on it', () => {
    const w = stop('f_mirren', ['frag_witnesses', 'forty_held']);
    hold(w, FLOOR.arrival + 0.5, -400, 0);
    w.fuel = 30;
    expect(near(w, 40, 'dark')).toBe(true);
    expect(w.fuel).toBeLessThanOrEqual(24.01);
    expect(w.wakeRelay).toBeNull();
    hold(w, 20, -15, 0);
    expect(w.flags.has('relay_f_mirren')).toBe(false);
    expect(w.gateWhy).not.toBe('reactivate the Sentinel');
  });
});

describe('the Hollows’ Sentinel', () => {
  it('Hollowforge: drifting, it wakes quiet at half rate; flying, it wakes fast and draws Thren knots', () => {
    const w = stop('h_forge', ['relay_h_forge_forced']);
    expect(w.bk!.def.twist).toBe('loud');
    hold(w, FLOOR.arrival + 0.5, -300, 0);
    // quiet: still in the ring, no knots and half the rate
    const u0 = w.uplink;
    hold(w, 6, -15, 0);
    expect(w.quiet).toBe(true);
    expect(w.uplinkLine).toBe('Waking it quietly');
    const quiet = w.uplink - u0;
    expect(quiet).toBeGreaterThan(0);
    // loud: moving through the ring, the charge runs faster and the noise brings motes
    let motes = 0;
    const u1 = w.uplink;
    for (let i = 0; i < Math.round(10 / STEP); i++) {
      const m = relayOf(w.bk!)!;
      w.ship.invuln = 99; w.ship.x = m.x - 15; w.ship.z = m.z; w.ship.vx = 40; w.ship.vz = 0;
      w.step(STEP, NO);
      motes += w.aliens.filter((a) => a.variant === 'mote').length;
      w.events.length = 0;
      for (let k = w.aliens.length - 1; k >= 0; k--) if (!w.aliens[k]!.ward) w.aliens.splice(k, 1);
      const open = w.comms ?? w.call; if (open) w.answer(open.def.choices[0]!.id);
    }
    expect(w.uplinkLine).toBe('Too loud · the Thren can hear');
    expect((w.uplink - u1) / 10).toBeGreaterThan((quiet / 6) * 1.5);
    expect(motes).toBeGreaterThan(0);
  });
});

describe('the Last Lanes’ Sentinel', () => {
  it('Lastlight: every Sentinel she woke answers, and the charge runs the faster for each', () => {
    const none = stop('l_lastlight', ['relay_l_lastlight_forced']);
    const many = stop('l_lastlight', ['relay_l_lastlight_forced', 'relay_first', 'relay_halden', 'relay_branford', 'relay_narrows', 'relay_rift', 'relay_m_kessel', 'relay_h_forge']);
    expect(many.bk!.def.twist).toBe('chorus');
    expect(none.chorus).toBe(1);
    expect(many.chorus).toBeGreaterThan(1.5);
    expect(many.chorus).toBeLessThanOrEqual(CHORUS_MAX);
    for (const w of [none, many]) { hold(w, FLOOR.arrival + 0.5, -300, 0); hold(w, 6, -15, 0); }
    expect(many.uplink / none.uplink).toBeCloseTo(many.chorus, 1);
    expect(many.uplinkLine).toBe('Waking up · the others are helping');
  });
});

// (the scene round it, in order, is tests/gathering.test.ts)
describe('the First Sentinel', () => {
  /** Her ship by the mast for `secs`, answering what comes; the hostiles that turned up, and the shots her friends fired. */
  const sit = (w: World, secs: number, clear = true): { came: number; flak: number } => {
    const out = { came: 0, flak: 0 };
    for (let i = 0; i < Math.round(secs / STEP); i++) {
      const m = relayOf(w.bk!)!;
      w.ship.invuln = 99; w.ship.x = m.x - 15; w.ship.z = m.z; w.ship.vx = w.ship.vz = 0;
      for (const a of w.aliens) if (!a.ward) a.hp = Math.max(a.hp, 500);
      const n = w.aliens.filter((a) => !a.ward).length;
      w.step(STEP, NO);
      out.came += Math.max(0, w.aliens.filter((a) => !a.ward).length - n);
      out.flak += w.events.filter((e) => e.type === 'flak').length; w.events.length = 0;
      if (clear) for (let k = w.aliens.length - 1; k >= 0; k--) if (!w.aliens[k]!.ward) w.aliens.splice(k, 1);
      const open = w.comms ?? w.call; if (open) w.answer(open.def.choices[0]!.id);
    }
    return out;
  };

  it('wakes with nobody sent against it, and the gate opens on it', () => {
    const w = stop('l_wane', ['friend_drift', 'job_long_walk_won']);
    expect(w.bk!.def.twist).toBe('threshold');
    hold(w, FLOOR.arrival + 0.5, -300, 0);
    expect(sit(w, 16).came).toBe(0);
    expect(w.uplink).toBeGreaterThan(1 / 3);
    sit(w, 40);
    expect(w.flags.has('relay_l_wane')).toBe(true);
  });

  it('has whoever came firing on anything near her once Calloway has called, the faster for each of them, and not before', () => {
    const shots = (flags: string[], called = true): number => {
      const w = stop('l_wane', flags), m = relayOf(w.bk!)!;
      hold(w, 1, -300, 0);
      if (called) w.flags.add(LAST_CALL);
      w.spawnHostile('picket', { x: m.x + 30, y: 0, z: m.z }, null, true);
      return sit(w, 10, false).flak;
    };
    const [none, one, two] = [[], ['friend_drift'], ['friend_drift', 'job_long_walk_won']].map((f) => shots(f));
    expect(none).toBe(0);
    expect(one).toBeGreaterThanOrEqual(3);
    expect(two! / one!).toBeGreaterThan(1.5);
    expect(shots(['friend_drift', 'job_long_walk_won'], false)).toBe(0);
  });
});

// a gate system's Sentinel goes by what the last hub Sentinel made of her when it believed her; one refusal never
// condemns her: the next Sentinel hears her out again (owner, 6 and 7 December 2026; sim/relaywake.ts)
describe('the region’s word travels on', () => {
  for (const trusted of [true, false]) {
    it(trusted ? 'a believed hub: the Rift opens itself, no card, no wave' : 'a refused hub: the Rift hears her out again', () => {
      const w = stop('rift');
      w.flags.add(trusted ? HUB_TRUSTED : HUB_FORCED);
      const rl = w.wakeRelay!;
      const cards: string[] = [];
      for (let i = 0; i < Math.round((FLOOR.arrival + 10) / STEP); i++) {
        w.ship.invuln = 99; w.ship.x = rl.x - 20; w.ship.z = rl.z; w.ship.vx = w.ship.vz = 0;
        w.step(STEP, NO); w.events.length = 0;
        const o = w.comms ?? w.call; if (o) { cards.push(o.def.id); w.answer(o.def.choices[0]!.id); }
      }
      if (trusted) { expect(cards).not.toContain('sentinel_hear'); expect(w.flags.has('relay_rift_trusted')).toBe(true); }
      else expect(cards).toContain('sentinel_hear');
    });
  }
});
