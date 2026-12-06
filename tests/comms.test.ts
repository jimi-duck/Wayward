import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import type { InputFrame } from '../src/input/types';
import { CARDS, FLAGS } from '../src/content/cards';
import { MODULES } from '../src/content/modules';
import { UPGRADES } from '../src/content/upgrades';
import { CARD_BY_ID, COMMS_FIRST, SHOWN_WORDS, SLOW, condOk, openCard, resolve, sensors, type Ctx } from '../src/sim/comms';
import { VARIANTS } from '../src/sim/enemies';
import { Rng } from '../src/sim/rng';
import { cy } from '../src/sim/purse';
import { World } from '../src/sim/world';

const input = (): InputFrame => ({ turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' });
const run = (w: World, seconds: number) => { for (let i = 0; i < Math.round(seconds / STEP); i++) w.step(STEP, input()); };

const ctx = (x: Partial<Ctx> = {}): Ctx => ({
  t: 300, heat: 0.3, cyrite: 10, fuel: 10, need: 20, tank: 40, chits: 0, plates: 3, maxPlates: 3,
  levels: {}, flags: new Set(), standing: {}, place: 'open', hostiles: 0, supplies: 12, kind: 'home', netted: true, behind: Infinity, ...x,
});

/** A quiet Breakout: no rock, no pursuit, no chance cards unless asked. */
function quiet(seed = 5): World {
  const w = new World(seed, { mode: 'breakout' });
  w.field.rocks = [];
  w.field.bulwarks = [];
  w.field.step = () => {};
  w.bk!.nextPursuit = Infinity;
  w.cardNext = Infinity;
  w.portCalled = true;
  return w;
}

describe('the cards', () => {
  it('number about thirty, of every kind, with unique ids', () => {
    expect(CARDS.filter((c) => (c.trigger ?? 'chance') !== 'follow').length).toBeGreaterThanOrEqual(30);
    expect(new Set(CARDS.map((c) => c.id)).size).toBe(CARDS.length);
    for (const k of ['trade', 'plea', 'job', 'warning', 'shakedown', 'checkpoint', 'distress', 'rumour']) expect(CARDS.some((c) => c.kind === k)).toBe(true);
  });

  it('only refer to things that exist', () => {
    const ups = new Set([...UPGRADES.map((u) => u.id), ...MODULES.map((m) => m.id)]);
    for (const c of CARDS) {
      // a notice with a ledger, or one of the opening's sheets (Sam's channel, the registry), asks for one action
      expect(c.choices.length, c.id).toBeGreaterThanOrEqual((c.ledger || c.glass || c.handover) && c.choices.length === 1 ? 1 : 2);
      expect(c.choices.length, c.id).toBeLessThanOrEqual(6);
      expect(new Set(c.choices.map((ch) => ch.id)).size, c.id).toBe(c.choices.length);
      for (const s of c.ships ?? []) expect(VARIANTS[s.variant], `${c.id} ship ${s.variant}`).toBeDefined();
      if (c.slow) expect(c.choices.some((ch) => ch.id === c.slow!.default), c.id).toBe(true);
      const truths = new Set((c.truths ?? []).map((t) => t.id));
      for (const ch of c.choices) {
        for (const t of ch.loseIf ?? []) expect(truths.has(t), `${c.id}.${ch.id} loses to ${t}`).toBe(true);
        if (ch.loseIf || ch.odds) expect(ch.lose, `${c.id}.${ch.id} can lose`).toBeDefined();
        for (const f of [ch.needs?.flag ?? []].flat()) expect(FLAGS[f], `${c.id}.${ch.id} flag ${f}`).toBeDefined();
        for (const id of [ch.needs?.fitted ?? []].flat()) expect(ups.has(id), `${c.id}.${ch.id} needs ${id}`).toBe(true);
        for (const id of Object.keys(ch.odds?.fitted ?? {})) expect(ups.has(id), `${c.id}.${ch.id} odds ${id}`).toBe(true);
        for (const o of [ch.win, ch.lose]) {
          if (!o) continue;
          if (o.follow) expect(CARD_BY_ID[o.follow.card], `${c.id}.${ch.id} follows ${o.follow.card}`).toBeDefined();
          for (const s of o.spawn ?? []) expect(VARIANTS[s.variant], `${c.id}.${ch.id} spawns ${s.variant}`).toBeDefined();
        }
      }
    }
  });

  it('gives every follow-up a card that leads to it', () => {
    const led = new Set(CARDS.flatMap((c) => c.choices.flatMap((ch) => [ch.win.follow?.card, ch.lose?.follow?.card])));
    for (const c of CARDS.filter((x) => x.trigger === 'follow')) expect(led.has(c.id), c.id).toBe(true);
  });
});

describe('the comms engine', () => {
  it('reads conditions off the ship', () => {
    expect(condOk({ short: true }, ctx({ fuel: 10 }))).toBe(true);
    expect(condOk({ short: true }, ctx({ fuel: 25 }))).toBe(false);
    // the purse does not stand in for the tank
    expect(condOk({ short: true }, ctx({ fuel: 10, cyrite: 99 }))).toBe(true);
    expect(condOk({ fuel: 8 }, ctx({ fuel: 10 }))).toBe(true);
    expect(condOk({ fuel: 8 }, ctx({ fuel: 7 }))).toBe(false);
    expect(condOk({ hungry: 5 }, ctx({ supplies: 3 }))).toBe(true);
    expect(condOk({ flag: 'codes' }, ctx())).toBe(false);
    expect(condOk({ noFlag: 'codes', heatMax: 0.5 }, ctx())).toBe(true);
    expect(condOk({ fitted: ['tp_bay', 'ut_scanner'] }, ctx({ levels: { ut_scanner: 1 } }))).toBe(true);
    expect(condOk({ standing: ['gutter', 2] }, ctx({ standing: { gutter: 1 } }))).toBe(false);
  });

  it('shows earned choices greyed out with what they need', () => {
    const o = openCard(CARD_BY_ID.gutter_toll!, ctx({ cyrite: 2 }), new Rng(1));
    const bay = o.choices.find((c) => c.id === 'bay')!;
    expect(bay.ok).toBe(false);
    expect(bay.needs.join()).toMatch(/Torpedo bay/);
    const friend = o.choices.find((c) => c.id === 'friend')!;
    expect(friend.needs.join()).toMatch(/friend in the Gutter/);
    const pay = o.choices.find((c) => c.id === 'pay')!;
    expect(pay.ok).toBe(false);
    expect(pay.needs.join()).toMatch(/4 Cyrite/);
    // fitted, the bay is a gamble on the odds
    const fitted = openCard(CARD_BY_ID.gutter_toll!, ctx({ levels: { tp_bay: 1 } }), new Rng(1)).choices.find((c) => c.id === 'bay')!;
    expect(fitted.ok).toBe(true);
    expect(fitted.odds).toBeCloseTo(0.7);
  });

  it('reads intent as well as the sensors allow', () => {
    const hit = (levels: Record<string, number>) => {
      const rng = new Rng(7);
      let right = 0;
      for (let i = 0; i < 600; i++) {
        const o = openCard(CARD_BY_ID.distress_tug!, ctx({ levels }), rng);
        if (o.read.intent === CARD_BY_ID.distress_tug!.truths!.find((t) => t.id === o.truth)!.read) right++;
      }
      return right / 600;
    };
    expect(sensors({})).toBeCloseTo(0.65);
    expect(hit({})).toBeGreaterThan(0.58);
    expect(hit({})).toBeLessThan(0.72);
    expect(hit({ ut_scanner: 1 })).toBeGreaterThan(0.8);
  });

  it('weighs their strength against yours', () => {
    const o = openCard(CARD_BY_ID.gutter_toll!, ctx(), new Rng(1));
    expect(o.read.them).toBeGreaterThan(0);
    expect(o.read.you).toBeGreaterThan(0);
    const armed = openCard(CARD_BY_ID.gutter_toll!, ctx({ levels: { tp_bay: 1, ph_emitters: 3 } }), new Rng(1));
    expect(armed.read.you).toBeGreaterThan(o.read.you);
    expect(openCard(CARD_BY_ID.rumour_seam!, ctx(), new Rng(1)).read.them).toBe(0);
  });

  it('shows the call and as many of the ship’s lines as fit in 24 words, and the rest behind the (i)', () => {
    const plain = openCard(CARD_BY_ID.checkpoint!, ctx({ heat: 0.5 }), new Rng(1));
    expect(plain.more).toEqual([]);
    const o = openCard(CARD_BY_ID.checkpoint!, ctx({ heat: 0.1, flags: new Set(['codes', 'fee_known']) }), new Rng(1));
    // 19 words of call and a 10-word line would be 29: everything the ship adds waits
    expect(o.text).toBe(plain.text);
    expect(o.more).toEqual(['She sounds bored. She has not been told who you are yet.', 'Your forged registration codes are ready.', 'You heard she can be handled.']);
    // a short call leaves room for the lines that fit, in order, and stops at the first that does not
    const short = openCard({ ...CARD_BY_ID.checkpoint!, text: '“Heave to.”' }, ctx({ heat: 0.1, flags: new Set(['codes', 'fee_known']) }), new Rng(1));
    expect(short.text).toBe('“Heave to.” She sounds bored. She has not been told who you are yet. Your forged registration codes are ready.');
    expect(short.text.split(/\s+/).length).toBeLessThanOrEqual(SHOWN_WORDS);
    expect(short.more).toEqual(['You heard she can be handled.']);
  });

  it('loses to the truth, whatever the odds', () => {
    const x = ctx({ cyrite: 200 });
    const o = openCard(CARD_BY_ID.story_registry!, x, new Rng(2));
    o.truth = 'by_book';
    expect(resolve(o, 'pay', x, new Rng(1))!.outcome.blockade).toBe('fight');
    o.truth = 'corrupt';
    const r = resolve(o, 'pay', x, new Rng(1))!;
    expect(r.outcome.blockade).toBe('pass');
    expect(r.cost.cyrite).toBe(o.fee);
  });

  it('offers the checkpoint as three ways through and a free fight, each with a kind of risk and no odds word', () => {
    const o = openCard(CARD_BY_ID.checkpoint!, ctx({ heat: 0.3 }), new Rng(1));
    expect(o.choices.map((c) => c.id)).toEqual(['run', 'rig', 'talk', 'basic_fight']);
    expect(o.choices.every((c) => c.risk)).toBe(true);
    const coded = openCard(CARD_BY_ID.checkpoint!, ctx({ heat: 0.3, flags: new Set(['codes']) }), new Rng(1));
    expect(coded.choices.map((c) => c.id)).toEqual(['run', 'spoof', 'talk', 'basic_fight']);
  });

  it('makes a lie harder the more they are looking', () => {
    const cool = openCard(CARD_BY_ID.checkpoint!, ctx({ heat: 0.1 }), new Rng(1)).choices.find((c) => c.id === 'talk')!;
    const hot = openCard(CARD_BY_ID.checkpoint!, ctx({ heat: 0.9 }), new Rng(1)).choices.find((c) => c.id === 'talk')!;
    expect(cool.odds!).toBeGreaterThan(hot.odds! + 0.3);
  });

  it('prices the registry checkpoint by heat', () => {
    const lo = openCard(CARD_BY_ID.story_registry!, ctx({ heat: 0.1 }), new Rng(1)).fee;
    const hi = openCard(CARD_BY_ID.story_registry!, ctx({ heat: 0.9 }), new Rng(1)).fee;
    expect(hi).toBeGreaterThan(lo);
  });
});

describe('comms in the Breakout', () => {
  it('does not call on a timer: it takes an opening, and a major card stops the world', () => {
    const w = new World(11, { mode: 'breakout' });
    w.bk!.nextPursuit = Infinity;
    w.field.rocks = [];
    w.storyMade = w.offerMade = w.callowayMet = true;
    w.desk.allowed = true;
    run(w, COMMS_FIRST + 1);
    expect(w.phase).toBe('play');
    expect(w.call).toBeNull();
    // on an opening (a fight just won), with a clear sky, a card comes: a call, or a panel
    w.desk.opp.won = Infinity;
    for (let i = 0; i < 6000 && !w.call && w.phase !== 'comms'; i++) { w.aliens = []; run(w, 0.1); }
    expect(w.call || w.comms).toBeTruthy();
    if (w.phase === 'comms') {
      const t = w.runTime;
      run(w, 3);
      expect(w.runTime).toBe(t);
    }
    const o = (w.comms ?? w.call)!;
    expect(w.answer(o.choices.findIndex((c) => c.ok))).toBe(true);
    expect(w.phase).toBe('play');
    expect(w.run.cards.length).toBe(1);
  });

  it('refuses a choice the ship has not earned', () => {
    const w = quiet();
    w.openComms(CARD_BY_ID.gutter_toll!);
    expect(w.answer('friend')).toBe(false);
    expect(w.phase).toBe('comms');
  });


  it('slows the world for an ambush, and takes the default when time runs out', () => {
    const w = quiet();
    w.bk!.heat = 0.5;
    w.openComms(CARD_BY_ID.office_ambush!);
    expect(w.aliens.length).toBe(3);
    const t = w.runTime;
    run(w, 1);
    expect(w.runTime - t).toBeCloseTo(SLOW, 1);
    expect(w.phase).toBe('comms');
    run(w, CARD_BY_ID.office_ambush!.slow!.timeout / SLOW + 1);
    expect(w.phase).toBe('play');
    expect(w.run.cards[0]).toMatchObject({ id: 'office_ambush', choice: 'fight' });
  });

  it('pays the ambushers off, and they break away', () => {
    const w = quiet();
    w.cyrite = 10;
    w.openComms(CARD_BY_ID.office_ambush!);
    w.answer('surrender');
    expect(w.cyrite).toBe(5);
    expect(w.aliens.every((a) => a.fleeing)).toBe(true);
  });

  it('pays a job on docking, and holds one that needs goods until they are aboard', () => {
    const w = quiet();
    w.openComms(CARD_BY_ID.haul_job!);
    w.answer('take');
    expect(w.jobs.length).toBe(1);
    const b = w.bk!;
    w.ship.x = b.port!.x; w.ship.z = b.port!.z; w.ship.vx = w.ship.vz = 0;
    const had = w.cyrite + w.fuel;
    run(w, 1.5);
    expect(w.phase).toBe('dock');
    expect(w.jobs.length).toBe(0);
    // pay is Cyrite like any other: the tank takes it first
    expect(w.cyrite + w.fuel - had).toBe(cy(60));
    expect(w.run.jobsDone).toBe(1);
    // a job that wants supplies waits until they are aboard
    w.undock();
    w.jobs.push({ id: 'salvage', text: 'Six supplies to the dock', at: 'port', give: { supplies: 6 }, pay: { text: 'Paid', chits: 70 } });
    w.supplies = 2;
    w.ship.x += 40;
    run(w, 0.5);
    w.ship.x = b.port!.x; w.ship.vx = w.ship.vz = 0;
    run(w, 1.5);
    expect(w.drain().some((e) => e.type === 'jobShort')).toBe(true);
    expect(w.jobs.length).toBe(1);
  });

  it('calls in a favour later', () => {
    const w = quiet();
    w.cyrite = 5;
    w.openComms(CARD_BY_ID.fuel_runner!);
    w.answer('favour');
    // six more, all in the purse (no tank since 28 November 2026)
    expect(w.cyrite).toBe(11);
    expect(w.flags.has('owes_runner')).toBe(true);
    run(w, 59);
    expect(w.call).toBeNull();
    // a follow-up is a call: it rides along, the world keeps going, and it waits out the desk's gap after the last card
    for (let i = 0; i < 100 && !w.call; i++) run(w, 1.5);
    expect(w.phase).toBe('play');
    expect(w.call!.def.id).toBe('runner_favour');
  });

  it('lets forged codes through the checkpoint, usually', () => {
    let passed = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const w = quiet(seed);
      w.flags.add('codes');
      w.bk!.heat = 0.3;
      w.openComms(CARD_BY_ID.checkpoint!);
      expect(w.comms!.choices.some((c) => c.id === 'rig')).toBe(false);
      w.answer('spoof');
      if (w.bk!.blockade === 'done') passed++;
    }
    expect(passed).toBeGreaterThan(24);
    expect(passed).toBeLessThan(40);
  });

  it('pays the job at the lane when the ship jumps', () => {
    const w = quiet();
    w.openComms(CARD_BY_ID.stowaways!);
    w.answer('take');
    const b = w.bk!;
    b.blockade = 'done';
    w.ship.x = b.lane.x; w.ship.z = b.lane.z;
    w.fuel = 25;
    run(w, 8);
    expect(w.run.escaped).toBe(true);
    expect(w.run.jobsDone).toBe(1);
    expect(w.standing.miners).toBe(3);
  });

  it('stays out of the arcade', () => {
    const w = new World(3);
    w.cardNext = 0;
    run(w, COMMS_FIRST + 5);
    expect(w.comms).toBeNull();
    expect(w.run.cards.length).toBe(0);
  });
});

describe('free basic answers', () => {
  it('gives every hostile stop a way to fight, run or talk (room permitting)', () => {
    for (const c of CARDS.filter((x) => ['checkpoint', 'shakedown'].includes(x.kind) && x.id !== 'narrows_checkpoint' && !x.handover && x.choices.length >= 2)) {
      const tones = new Set(c.choices.map((x) => x.tone));
      expect(tones.has('fight'), `${c.id} fight`).toBe(true);
      if (c.choices.length < 6) { expect(tones.has('run'), `${c.id} run`).toBe(true); expect(tones.has('bluff'), `${c.id} talk`).toBe(true); }
    }
  });
});
