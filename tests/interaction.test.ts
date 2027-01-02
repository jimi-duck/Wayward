import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { SCRIPT } from '../src/content/script';
import { sortieDef } from '../src/sim/journey';
import { journeyAtHub } from '../src/sim/skip';
import { Script } from '../src/sim/script';
import { World } from '../src/sim/world';

// Story arrivals answer the player (owner brief, 17 December 2026): a place she reaches stays in the sky, spent; Kessler's Wreck
// plays cut, recorder, recording, at the wreck; a beat that is due is heard before the jump; lines about a system stay in it.

const NO = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' } as const;

function belt(flags: string[] = []): World {
  const j = journeyAtHub(7, undefined, 'belt');
  j.status = 'sortie';
  j.carry.flags.push(...flags);
  return new World(11, { mode: 'breakout', sortie: { ...sortieDef(j), pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, blockade: false, place: null, thren: 0, calloway: Infinity }, carry: j.carry });
}

/** Sits by the live story place (or stays put once there is none), answering each card with its first answer. */
function run(w: World, secs: number, done: () => boolean, cards: string[] = []): void {
  let at = { x: w.ship.x, z: w.ship.z };
  for (let i = 0; i < secs / STEP && !done(); i++) {
    const open = w.comms ?? w.call;
    if (open) { cards.push(open.def.id); w.answer(open.def.choices[0]!.id); }
    const sp = w.storyPlace;
    if (sp) at = { x: sp.x + 3, z: sp.z };
    w.ship.x = at.x; w.ship.z = at.z; w.ship.vx = w.ship.vz = 0;
    w.ship.invuln = 99;
    w.step(STEP, NO);
    w.events.length = 0;
  }
}

/** Docks at the Scrap Exchange and hears Dov out (content/berths.ts belt_dov): his favour starts as she leaves. */
function meetDov(w: World): void {
  const p = w.bk!.port!;
  w.ship.x = p.x; w.ship.z = p.z; w.ship.vx = w.ship.vz = 0;
  for (let i = 0; i < 3 / STEP && w.phase !== 'dock'; i++) { w.ship.invuln = 99; w.step(STEP, NO); }
  expect(w.berthDue()?.id).toBe('belt_dov');
  w.berthSeen('belt_dov');
  w.ship.invuln = 99;
  w.step(STEP, NO);
}

describe('Kessler’s Wreck, as one scene', () => {
  // (Dov asks at the dock since 1 January 2027, and she keeps Custody off while he cuts: content/favours.ts recorder)
  it('Dov asks at the dock, she keeps Custody off while he cuts, the recorder comes aboard, and Ada’s recording plays there, not systems later', () => {
    const w = belt();
    meetDov(w);
    const cards: string[] = [];
    run(w, 300, () => w.flags.has('ada_heard'), cards);
    // (whether Dov is a friend for it is hers to win: this ship only sits by the wreck)
    expect(w.flags.has('recorder_cut')).toBe(true);
    expect(w.flags.has('frag_blackbox')).toBe(true);
    expect(w.flags.has('ada_heard')).toBe(true);
    expect(cards).toContain('story_ada');
    // the wreck is still there, spent
    expect(w.spentPlaces.some((p) => p.look === 'wreck')).toBe(true);
  });

  it('an old save that already has the recorder plays neither the cut nor the pickup again', () => {
    const w = belt(['berth_belt_dov', 'friend_dov', 'frag_blackbox']);
    w.step(STEP, NO);
    expect(w.storyPlace?.def.id).not.toBe('bk_recorder');
  });
});

describe('a place she has reached', () => {
  it('stays in the sky after a reload, from the flags alone', () => {
    const w = belt();
    meetDov(w);
    run(w, 300, () => w.flags.has('frag_blackbox'));
    const spent = w.spentPlaces.map((p) => p.look);
    expect(spent).toContain('wreck');
    const again = belt([...w.flags]);
    expect(again.spentPlaces.map((p) => p.look)).toContain('wreck');
  });
});

describe('the script at the Jump Gate', () => {
  it('hands over a card of this stop that is due, so it opens before the jump', () => {
    const row = SCRIPT.find((r) => 'card' in r.do && r.stop === 'b_kessler')!;
    const sc = new Script(SCRIPT, row.stop, new Set());
    (sc as unknown as { queue: Array<{ id: string; at: number; carried: boolean }> }).queue.push({ id: row.id, at: 0, carried: false });
    expect(sc.dueAtGate(5)).toBe('card' in row.do ? row.do.card : null);
    expect(sc.dueAtGate(5)).toBe('card' in row.do ? row.do.card : null); // held until answered
  });

  it('drops waiting notices and radio about this system at the jump, and keeps main beats and cards', () => {
    const local = SCRIPT.find((r) => r.stop === 'b_kessler' && !r.main && 'radio' in r.do)!;
    const card = SCRIPT.find((r) => r.stop === 'b_kessler' && 'card' in r.do)!;
    const sc = new Script(SCRIPT, 'b_kessler', new Set());
    const q = (sc as unknown as { queue: Array<{ id: string; at: number; carried: boolean }> }).queue;
    q.push({ id: local.id, at: 0, carried: false }, { id: card.id, at: 0, carried: false });
    expect(sc.dropLocal().map((r) => r.id)).toEqual([local.id]);
    expect((sc as unknown as { queue: Array<{ id: string }> }).queue.map((x) => x.id)).toEqual([card.id]);
  });
});

describe('places that answer when she flies close (exploration pass, 18 December 2026)', () => {
  it('Ada’s old wreck says what came of it once the recorder is aboard, close by only', async () => {
    const { siteTags } = await import('../src/sim/sitetags');
    const w = belt();
    meetDov(w);
    run(w, 300, () => w.flags.has('frag_blackbox'));
    const wreck = w.spentPlaces.find((p) => p.look === 'wreck')!;
    w.ship.x = wreck.x + 20; w.ship.z = wreck.z;
    expect(siteTags(w).find((g) => g.name === 'Ada’s old wreck')?.line).toBe('Recorder cut free · it’s in your file');
    w.ship.x = wreck.x + 600;
    expect(siteTags(w).some((g) => g.name === 'Ada’s old wreck')).toBe(false);
  });

  // (it was a card, and it stopped the walk with the Drift in the middle; owner, 1 January 2027. A Thren hull turns up as Ada's recording ends)
  it('ADA-1 says who the Thren are on the radio as the first one comes, once, and no Sentinel warns of them before her', () => {
    const w = belt(['relay_narrows', 'relay_narrows_trusted']);
    meetDov(w);
    const said: string[] = [], cards: string[] = [];
    let came = -1, told = -1;
    for (let i = 0; i < 400 / STEP && !(came >= 0 && w.runTime > came + 30); i++) {
      const open = w.comms ?? w.call;
      if (open) {
        cards.push(open.def.id);
        w.answer(open.def.choices[0]!.id);
        if (open.def.id === 'story_ada') { came = w.runTime; w.spawnHostile('mote', { x: w.ship.x + 40, y: 0, z: w.ship.z }); }
      }
      const sp = w.storyPlace;
      if (sp) { w.ship.x = sp.x + 3; w.ship.z = sp.z; w.ship.vx = w.ship.vz = 0; }
      w.ship.invuln = 99;
      w.step(STEP, NO);
      for (const e of w.events.splice(0)) if (e.type === 'ping') { said.push(e.id); if (e.id === 'now_thren') { told = w.runTime; expect(e.caller).toBe('core'); } }
    }
    expect(came).toBeGreaterThan(0);
    // at once, over anything: she is on them in seconds
    expect(told - came).toBeLessThan(3);
    expect(said.filter((id) => id === 'now_thren')).toHaveLength(1);
    expect(said.slice(0, said.indexOf('now_thren')).some((id) => id.startsWith('swarm_warn'))).toBe(false);
    expect(w.flags.has('thren_met')).toBe(true);
    // and nothing she has to close
    expect(cards.at(-1)).toBe('story_ada');
  });
});
