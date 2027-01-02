import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { BOARDS, boardFlag, SEEN } from '../src/content/board';
import { CARD_BY_ID, choiceView, condOk } from '../src/sim/comms';
import { finaleCard, newDossier, study, type Dossier } from '../src/sim/calloway';
import { HELD_FLAG } from '../src/content/capture';
import { meetAt } from '../src/content/hubs';
import { SCRIPT } from '../src/content/script';
import { FAVOURS } from '../src/content/favours';
import { CHASE_ROWS } from '../src/content/script/chase';
import { SITUATIONS, SITUATION_BY_ID } from '../src/content/situations';
import { Desk } from '../src/sim/desk';
import { derive } from '../src/sim/evidence';
import { Floor } from '../src/sim/floor';
import { jobReward } from '../src/sim/jobpay';
import { endSortie, options, plot, sortieDef, type Journey } from '../src/sim/journey';
import { relayOf } from '../src/sim/breakout';
import { Rng } from '../src/sim/rng';
import { scriptKey } from '../src/sim/road';
import { Script, type Ctx, type Output, type Row } from '../src/sim/script';
import { HUB_PICKS, journeyAtHub, type HubPick } from '../src/sim/skip';
import { World } from '../src/sim/world';

// The story plays as it is written (docs/BALANCE-PACING.md): each of these was found on 25 December 2026 by flying the whole road and
// writing down everything the player is shown.

const NO = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' } as const;
const radio = (id: string, on: Row['on'], extra: Partial<Row> = {}): Row => ({ id, stop: 's', on, do: { radio: { from: 'Sam', caller: 'miners', text: id } }, ...extra });
const ctx = (over: Partial<Ctx> = {}): Ctx => ({ t: 10, arrived: 0, busy: 'free', free: true, slow: true, tank: 0, pursuit: Infinity, dist: () => Infinity, flags: new Set<string>(), cardDone: () => true, ...over });
const said = (o: Output[]) => o.flatMap((x) => ('radio' in x ? [x.radio.text] : []));

/** A hub flown from its start with nobody after her. */
function hub(pick: HubPick, ...flags: string[]): { j: Journey; w: World } {
  const j = journeyAtHub(7, undefined, pick);
  j.status = 'sortie';
  j.carry.flags.push(...flags);
  return { j, w: new World(11, { mode: 'breakout', sortie: { ...sortieDef(j), pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, blockade: false, place: null, thren: 0, calloway: Infinity }, carry: j.carry }) };
}
/** Answer the card or call that is open with the first thing the ship can do. True if there was one. */
function answered(w: World): boolean {
  const open = w.comms ?? w.call;
  if (open) w.answer((open.choices.find((c) => c.ok) ?? open.def.choices[0]!).id);
  return !!open;
}
/** Hold her at a spot until `until`; other cards get their first answer. */
function hold(w: World, secs: number, at: { x: number; z: number }, until: () => boolean = () => false): void {
  for (let i = 0; i < secs / STEP && !until(); i++) {
    if (answered(w)) continue;
    w.ship.x = at.x; w.ship.z = at.z; w.ship.vx = w.ship.vz = 0; w.ship.invuln = 99;
    w.step(STEP, NO);
  }
}

describe('the story’s lines', () => {
  it('go on from a line heard on an earlier visit: a wreck between the two does not cut the chain', () => {
    const rows = [radio('a', { on: 'arrive' }), radio('b', { on: 'after', row: 'a', delay: 5 })];
    const s = new Script(rows, 's', new Set(['a']));
    expect(said(s.step(ctx({ t: 3 })))).toEqual([]);
    expect(said(s.step(ctx({ t: 6 })))).toEqual(['b']);
  });

  it('do not wait behind news carried from the last system', () => {
    const rows = [radio('news', { on: 'arrive' }), { ...radio('here', { on: 'arrive' }), stop: 't' }];
    const s = new Script(rows, 't', new Set(), ['news']);
    // a job is on, so the news waits; this system's own line does not
    expect(said(s.step(ctx({ free: false })))).toEqual(['here']);
    expect(said(s.step(ctx({ t: 20, free: false })))).toEqual([]);
    expect(said(s.step(ctx({ t: 30 })))).toEqual(['news']);
  });

  it('never queue an arrival’s notice: it is the title card’s line, and a place inside a hub has its name over it', () => {
    const row: Row = { id: 'n', stop: 's', on: { on: 'arrive' }, do: { notice: { tone: 'teal', headline: 'Kessel Hold' } } };
    const road = new Script([row], 's', new Set()), place = new Script([row], 's', new Set(), [], new Map(), 'hub');
    expect(road.step(ctx({ t: 1, busy: 'fight', free: false })).length).toBe(1);
    expect(place.step(ctx({ t: 1 }))).toEqual([]);
    expect(place.played('n')).toBe(true);
  });

  it('answer a job as it ends, ahead of what was already waiting', () => {
    const rows = [radio('a', { on: 'arrive' }), radio('b', { on: 'arrive' }), radio('thanks', { on: 'flag', flag: 'job_lifeboat_won' })];
    const s = new Script(rows, 's', new Set());
    expect(said(s.step(ctx({ t: 10 })))).toEqual(['a']);
    expect(said(s.step(ctx({ t: 13, flags: new Set(['job_lifeboat_won']) })))).toEqual(['thanks']);
  });

  it('open a card that belongs to the one just answered at once, as one scene', () => {
    const rows: Row[] = [
      { id: 'one', stop: 's', on: { on: 'arrive' }, do: { card: 'story_a' } },
      { id: 'two', stop: 's', on: { on: 'after', row: 'one', delay: 1 }, do: { card: 'story_b' } },
    ];
    const s = new Script(rows, 's', new Set());
    let open = true;
    const at = (t: number) => s.step(ctx({ t, free: t > 100, cardDone: () => !open })).filter((o): o is Extract<Output, { card: string }> => 'card' in o);
    s.step(ctx({ t: 5, cardDone: () => false }));
    open = false;
    // (nothing else would let a card through here: the moment is not free)
    const next = [...at(8), ...at(9.1), ...at(9.6)];
    expect(next.map((o) => [o.card, o.now])).toEqual([['story_b', true]]);
  });
});

describe('a wreck', () => {
  it('at the last gate is a wreck, not the end of the journey, with Calloway in the system or not', () => {
    const { j } = hub('last');
    const wane = j.chart.systems.find((s) => s.name === 'Wane Rest')!;
    j.at = wane.id; j.trail.push(wane.id); j.dest = j.chart.edge;
    const w = new World(11, { mode: 'breakout', sortie: sortieDef(j), carry: j.carry });
    const out = endSortie(j, { ...w.result(), ended: 'destroyed', calloway: true });
    expect(out.kind).toBe('adrift');
    expect(j.status).toBe('sortie');
    expect(j.at).toBe(wane.id);
  });

  it('with Calloway in the system is a scene aboard the Patience on any road stop', () => {
    for (const name of ['Rift', 'Scrapgate', 'Tollgate']) {
      const { j } = hub('last');
      const s = j.chart.systems.find((x) => x.name === name || x.name === `The ${name}`)!;
      j.at = s.id; j.trail.push(s.id);
      let held = 0;
      for (let n = 0; n < 40 && !held; n++) {
        const k: Journey = JSON.parse(JSON.stringify(j));
        k.day += n;
        const w = new World(11, { mode: 'breakout', sortie: sortieDef(k), carry: k.carry });
        const out = endSortie(k, { ...w.result(), ended: 'destroyed', calloway: true });
        expect(['adrift', 'held'], name).toContain(out.kind);
        expect(k.status, name).toBe('sortie');
        if (out.kind === 'held') { held++; expect(k.carry.flags).toContain(HELD_FLAG); expect(k.at).toBe(s.id); }
      }
    }
  });
});

describe('a Sentinel’s questions', () => {
  it('are asked from where they were cut short: a wreck between two of them does not leave it listening for ever', () => {
    const board = BOARDS.find((b) => b.stop === 'halden')!;
    const { w } = hub('halden', 'ilse_lead', 'brook_met', 'restocked_halden', 'ilse_met', 'frag_order', 'order_aboard', 'clue_order_sig', 'copy_warden', 'ada_named', 'berth_halden_dock', `board_asked_halden`, boardFlag(board.cards[0]!, true));
    const mast = relayOf(w.bk!)!;
    hold(w, 90, { x: mast.x + 20, z: mast.z }, () => w.comms?.def.id === board.cards[1]);
    expect(w.comms?.def.id).toBe(board.cards[1]);
  });
});

describe('a job’s call', () => {
  const card = { id: 'sc_test' } as never;
  it('does not ring on the gate’s doorstep, and holds nothing of the story back while it waits', () => {
    const d = new Desk(new Rng(1), 0);
    d.offer(card, 'important', 0, false, true, true);
    d.waitGate = true;
    expect(d.next('free', 500)).toBeNull();
    // (Oren's third question waited for this call, and this call for Oren)
    expect(d.eagerWaiting()).toBe(false);
    d.offer({ id: 'story_brook_road' } as never, 'major', 0, false, true);
    expect(d.next('free', 500)?.def.id).toBe('story_brook_road');
    d.waitGate = false;
    expect(d.eagerWaiting()).toBe(true);
    expect(d.next('free', 500)?.def.id).toBe('sc_test');
  });

  it('waits its turn at Oren’s light: he asks first', () => {
    const { w } = hub('last', 'light_1', 'light_2');
    const at = w.bk!.areas!.find((a) => a.script === 'l_step')!;
    hold(w, 12, at);
    w.desk.offer({ id: 'sc_test', from: '', title: '', text: '', choices: [{ id: 'ok', label: 'ok', tone: 'honest', hint: '', win: { text: '' } }] } as never, 'important', w.runTime, false, true, true);
    hold(w, 40, at, () => w.comms?.def.id === 'story_oren_why');
    expect(w.comms?.def.id).toBe('story_oren_why');
  });

  // (the Scrap Exchange's, Kindmere's and the claim office's jobs left the road on 1 January 2027: the dock is where she meets the
  // system's one person, content/berths.ts, and its work is a favour out on her way)
  it('deals no job at a dock: its work stands off it, on the way to the gate', () => {
    for (const pick of HUB_PICKS) {
      const { w } = hub(pick);
      const b = w.bk!, port = b.port;
      if (!port) continue;
      // (a story's own scene may wait there for its card: Brook's chase, from Halden's fuel dock)
      const job = (s: string) => { const o = b.def.areaJobs?.[s]; return !!o && SITUATION_BY_ID[o.sit]!.hail >= 0; };
      expect(b.areas?.filter((a) => job(a.script) && Math.hypot(a.x - port.x, a.z - port.z) < 60).map((a) => a.script), pick).toEqual([]);
    }
  });

  it('promises the quick bonus only on a job with a clock', () => {
    const num = (n: number) => String(n);
    const clocked = SITUATIONS.find((s) => s.goal.limit > 0 && typeof s.win?.chits === 'number')!, open = SITUATIONS.find((s) => s.goal.limit === 0 && s.goal.kind === 'defend' && typeof s.win?.chits === 'number')!;
    const pay = (id: string) => Number(jobReward(id, SITUATION_BY_ID[id]!.win!, 1, num)[0]!.match(/\d+/)![0]);
    const flat = (id: string) => pay(id) / (SITUATION_BY_ID[id]!.win!.chits as number);
    expect(flat(clocked.id)).toBeGreaterThan(flat(open.id) * 1.15);
  });
});

describe('who comes to the Threshold', () => {
  const after = (...flags: string[]) => { const f = new Set(flags); derive(f); return f; };
  // (the friends her favours made, since 1 January 2027: the Last Toll's jobs that could turn them away left the road)
  it('is who she helped: the friends her favours made', () => {
    expect(after('drift_walked').has('drift_stands')).toBe(true);
    expect(after('friend_drift').has('drift_stands')).toBe(true);
    expect(after().has('drift_stands')).toBe(false);
    // the Quiet Line: Ilse's, for Brook's medicine; the witness alone is a step of the Line, not a friend
    expect(after('friend_ilse').has('line_stands')).toBe(true);
    expect(after('job_the_witness_won').has('line_stands')).toBe(false);
    // and it is worked out afresh: a flag gone takes them away again
    const f = after('friend_ilse');
    f.delete('friend_ilse');
    derive(f);
    expect(f.has('line_stands')).toBe(false);
  });
});

describe('what a Sentinel saw her do', () => {
  it('is something she can have done: every flag it goes by is set somewhere', () => {
    const jobs = new Set(SITUATIONS.map((s) => s.id));
    const set = new Set(SITUATIONS.flatMap((s) => [s.win, s.lose].flatMap((o) => [o?.flag ?? []].flat())));
    // a favour's friend (content/favours.ts), and what a run leaves on the way: a slip's light on her, the escort's last ship (sim/mission.ts)
    for (const f of FAVOURS) set.add(f.friend);
    for (const s of SITUATIONS) { if (s.goal.kind === 'slip') set.add(`${s.id}_seen`); if (s.actors?.some((a) => a.last)) set.add(`${s.id}_last`); }
    for (const [stop, rows] of Object.entries(SEEN)) for (const r of rows) for (const f of [...r.good, ...r.dark]) {
      const job = /^job_(.+)_(won|lost|declined|ignored|[a-z]+)$/.exec(f);
      expect(set.has(f) || (!!job && jobs.has(job[1]!)), `${stop}: ${f}`).toBe(true);
    }
  });
});

describe('Halden’s Reach', () => {
  it('keeps its debris ring off every straight way the story sends her', () => {
    const { w } = hub('halden');
    const b = w.bk!, ilse = meetAt(b.def.hub!, b), mast = relayOf(b)!, dead = w.severance.dead!;
    const legs = [[{ x: 0, z: 0 }, b.port!], [b.port!, ilse], [ilse, mast], [mast, b.lane]] as const;
    for (const [a, c] of legs) {
      const dx = c.x - a.x, dz = c.z - a.z, k = Math.max(0, Math.min(1, ((dead.x - a.x) * dx + (dead.z - a.z) * dz) / (dx * dx + dz * dz)));
      // the ring is 62 across from its middle, 14 deep
      expect(Math.hypot(a.x + dx * k - dead.x, a.z + dz * k - dead.z)).toBeGreaterThan(62 + 14 + 30);
    }
  });
});

describe('the little Thren at the Slow Door', () => {
  /** The Slow Door as the road deals it, nobody after her. */
  function door(): World {
    const j = journeyAtHub(7, undefined, 'deep');
    j.at = j.chart.systems.find((x) => x.name === 'The Slow Door')!.id;
    j.dest = null;
    plot(j, options(j)[0]!.to.id);
    j.status = 'sortie';
    return new World(11, { mode: 'breakout', sortie: { ...sortieDef(j), pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, blockade: false, thren: 0.5 }, carry: j.carry });
  }

  it('are there when she comes, named as she nears the gate, and drift off if she lets them pass', () => {
    const w = door(), lane = w.bk!.lane;
    w.step(STEP, NO);
    const motes = w.aliens.filter((a) => a.ward?.tag === 'Thren on the gate');
    expect(motes).toHaveLength(6);
    for (const m of motes) expect(Math.hypot(m.x - lane.x, m.z - lane.z)).toBeLessThan(200);
    expect(w.flags.has('slow_motes')).toBe(false);
    // stopped by the door's Sentinel, she is near enough to be told
    const by = relayOf(w.bk!)!;
    hold(w, 60, by, () => w.flags.has('slow_motes'));
    expect(w.flags.has('slow_motes')).toBe(true);
    // they never turn on her, and they go
    const from = motes.map((m) => Math.hypot(m.x - lane.x, m.z - lane.z));
    hold(w, 30, by);
    motes.forEach((m, i) => {
      if (!w.aliens.includes(m)) return;
      expect(m.ward).toBeTruthy();
      expect(Math.hypot(m.x - lane.x, m.z - lane.z)).toBeGreaterThan(from[i]!);
    });
  });

  it('leave a quiet ship alone, and come for one that fires on them', () => {
    const turned = (w: World) => w.aliens.filter((a) => a.faction === 'thren' && !a.ward);
    const quiet = door(), by = relayOf(quiet.bk!)!;
    hold(quiet, 100, by, () => turned(quiet).length > 0);
    expect(turned(quiet)).toHaveLength(0);
    const loud = door();
    hold(loud, 5, by);
    const six = loud.aliens.filter((a) => a.ward?.tag === 'Thren on the gate'), at = { x: six[0]!.x + 30, z: six[0]!.z };
    hold(loud, 0.1, at);
    loud.hurtAlien(six[0]!, 1, 'laser', six[0]!.x, six[0]!.y, six[0]!.z);
    expect(turned(loud)).toHaveLength(6);
    // and more come
    const more = () => turned(loud).some((a) => !six.includes(a));
    hold(loud, 80, at, more);
    expect(more()).toBe(true);
  });
});

// Every one of these was in the script and never reached her: she had flown out, or something else had the radio
describe('the lines nobody ever heard', () => {
  /** What the radio says, in order, as she sits at a spot: [seconds, row]. */
  function listen(w: World, secs: number, at: { x: number; z: number }): Array<[number, string]> {
    const out: Array<[number, string]> = [];
    for (let i = 0; i < secs / STEP; i++) {
      if (answered(w)) continue;
      w.ship.x = at.x; w.ship.z = at.z; w.ship.vx = w.ship.vz = 0; w.ship.invuln = 99;
      w.step(STEP, NO);
      for (const e of w.events.splice(0)) if (e.type === 'ping') out.push([w.runTime, e.id]);
    }
    return out;
  }

  it('a row that asks for it is said next, ahead of the queue and with no gap', () => {
    const rows = [radio('a', { on: 'arrive' }), radio('b', { on: 'arrive' }), radio('now', { on: 'flag', flag: 'f' }, { cue: true })];
    const s = new Script(rows, 's', new Set());
    expect(said(s.step(ctx({ t: 10 })))).toEqual(['a']);
    expect(said(s.step(ctx({ t: 10.1, flags: new Set(['f']) })))).toEqual(['now']);
    expect(said(s.step(ctx({ t: 20 })))).toEqual(['b']);
  });

  it('a line that answers another is said straight after it, whatever was waiting', () => {
    const ping = (id: string, lead?: string) => ({ type: 'ping', id, from: 'Sam', caller: 'miners', text: 'One two three.', moment: 'calm', system: '', ...(lead ? { lead } : {}) }) as const;
    const f = new Floor(), out: string[] = [];
    f.spaced = true;
    f.take([ping('cue_a')], 20);
    for (let t = 20; t < 80; t += 0.1) {
      if (Math.abs(t - 21) < 0.05) f.take([ping('story_news')], t);
      if (Math.abs(t - 22) < 0.05) f.take([ping('scene_b', 'a')], t);
      const e = f.step(t, true);
      if (e?.type === 'ping') out.push(e.id);
    }
    expect(out).toEqual(['cue_a', 'scene_b', 'story_news']);
  });

  it('Kessel Hold: Doris has the news, and nobody else calls before she has docked (1 January 2027: Oduya is met, not heard)', () => {
    // (the Narrows' Sentinel is awake behind her, so Doris has news of it)
    const { w } = hub('kessel', 'relay_narrows');
    const heard = listen(w, 45, { x: 0, z: 0 }).map(([, id]) => id).filter((id) => !/^(traffic|resident|sight)_/.test(id));
    expect(heard).toEqual(['story_lan_kessel']);
    expect(w.berthDue()).toBeNull();
    expect(w.storyGoal().quiet).toContain('Councillor Oduya waits at The Claim Hall');
  });

  it('the Tollgate: once her field is down nobody else has anything to say (owner, 1 January 2027; it was Calloway, a broadcast and Brook)', () => {
    const s = new Script(SCRIPT, 'tollgate', new Set(['tg_sentinel', 'tg_hand'])), out: string[] = [];
    const flags = new Set(['on_road', 'hubs', 'field_dropped', 'warden_note_6', 'brook_free', 'field_talked']);
    for (let t = 10; t < 60; t += 0.25) for (const o of s.step(ctx({ t, flags }))) { if ('radio' in o) out.push(o.radio.row!); if ('wall' in o) flags.add(o.wall); }
    expect(out).toEqual([]);
    expect(flags.has('escorts_barred')).toBe(true);
  });

  it('Hollowforge: she flies past the ore train, someone aboard answers, and ADA-1 has the last word', () => {
    const { w } = hub('hollows', 'escorts_barred', 'pattern_seen', 'voices_heard');
    const k = w.bk!.sights!.find((x) => x.id === 'hf_kestrel')!;
    expect(k.look).toBe('train');
    hold(w, 60, { x: 0, z: 0 });
    w.events.length = 0;
    const from = w.runTime, near = { x: k.x + 60, z: k.z };
    // (the Kestrel is Hollowforge's favour since 1 January 2027: a survivor answers once she has got them out, done for her here)
    const heard = listen(w, 12, near);
    expect(w.stage?.def.id).toBe('kestrel');
    (w.stage as unknown as { finish(x: World, r: string): void }).finish(w, 'won');
    heard.push(...listen(w, 35, near));
    const ids = heard.map(([, id]) => id).filter((id) => /hf_kestrel|hf_train|hf_core/.test(id));
    expect(ids).toEqual(['cue_hf_kestrel', 'story_hf_train', 'scene_hf_core_cost']);
    // one scene, over before she is far from it
    expect(heard.find(([, id]) => id === 'scene_hf_core_cost')![0] - from).toBeLessThan(50);
  });
});

describe('a hub’s places', () => {
  it('stand clear of each other, so each one’s story can start', () => {
    // Dusk Mark lay inside Dimrim's ring, so a pilot who came from Dimrim was still at Dimrim there and none of its story ever played
    for (const pick of HUB_PICKS) {
      const as = hub(pick).w.bk!.areas ?? [];
      for (const [i, a] of as.entries()) for (const b of as.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z), `${a.name} and ${b.name}`).toBeGreaterThan(Math.max(a.r + b.r / 2, b.r + a.r / 2));
    }
  });

  it('say nothing of a hunt that is not coming', () => {
    // (the old road hunted her at these stops; as places in a hub they do not, sim/journey.ts)
    for (const r of CHASE_ROWS) expect(r.if?.not, r.id).toContain('hubs');
  });

  it('Dusk Mark: the pickets hold their fire, Ashgrove signs her through, and Calloway makes her last offer', () => {
    const { w } = hub('last', 'ashgrove_met', 'light_1', 'light_2', 'light_3');
    const at = (id: string) => w.bk!.areas!.find((a) => a.script === id)!;
    hold(w, 20, at('l_dimrim'));
    const d = at('l_dusk'), heard: string[] = [], cards: string[] = [];
    for (let i = 0; i < 100 / STEP && !cards.includes('offer_stop'); i++) {
      const open = w.comms ?? w.call;
      if (open) { cards.push(open.def.id); answered(w); continue; }
      w.ship.x = d.x; w.ship.z = d.z; w.ship.vx = w.ship.vz = 0; w.ship.invuln = 99;
      w.step(STEP, NO);
      for (const e of w.events.splice(0)) if (e.type === 'ping') heard.push(e.id);
    }
    expect(w.aliens.filter((a) => a.ward?.temper === 'wary' && a.ward.tag.includes('Calloway')).length).toBe(3);
    expect(heard).toContain('story_lk_ash');
    expect(w.flags.has('ashgrove_clean')).toBe(true);
    expect(cards).toContain('offer_stop');
  });
});

describe('the Net', () => {
  // after a wreck at Ringhold the Net had the system, and a Custody capital ship stood at its gate against a stock ship (docs/ROAD.md)
  it('deals no checkpoint of its own at a stop of the road, and still starts the system hotter', () => {
    const j = journeyAtHub(7);
    let stops = 0, hotter = 0;
    for (const s of j.chart.systems) {
      if (s.kind === 'home') continue;
      j.at = s.id;
      delete j.chart.net[s.id];
      const free = sortieDef(j);
      j.chart.net[s.id] = 1;
      const held = sortieDef(j);
      expect(held.blockade, s.name).toBe(!!held.checkpoint);
      if (held.heat > free.heat) hotter++;
      stops++;
    }
    expect(stops).toBeGreaterThan(15);
    expect(hotter).toBeGreaterThan(0);
  });
});

describe('the gates’ fights', () => {
  /** A gate system up to its checkpoint's card, with nobody else after her. */
  const gate = (script: string): World => {
    const j = journeyAtHub(7);
    j.status = 'sortie';
    j.at = j.chart.systems.find((s) => scriptKey(j.chart, s) === script)!.id;
    const def = sortieDef(j);
    const w = new World(11, { mode: 'breakout', sortie: { ...def, pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, place: null, thren: 0, calloway: Infinity }, carry: j.carry });
    hold(w, 60, { x: w.bk!.lane.x, z: w.bk!.lane.z - 90 }, () => w.comms?.def.id === def.checkpoint);
    expect(w.comms?.def.id, script).toBe(def.checkpoint);
    return w;
  };
  /** Her weapons-hot answer, and who comes: a capital ship's name, or the hulls. */
  const fight = (w: World): { ship: string; hulls: string[]; told: boolean } => {
    const was = new Set(w.aliens.map((a) => a.id));
    w.events.length = 0;
    w.answer(w.comms!.def.choices.find((c) => c.tone === 'fight')!.id);
    const hulls = w.aliens.filter((a) => !was.has(a.id)).map((a) => a.variant);
    let ship = '', told = false;
    for (let i = 0; i < 10 / STEP && !ship; i++) {
      w.ship.invuln = 99;
      w.step(STEP, NO);
      for (const e of w.events) { if (e.type === 'bossWarn') told = e.told; if (e.type === 'bossArrive') ship = e.name; }
      w.events.length = 0;
    }
    return { ship, hulls, told };
  };

  // all four brought the CCV Diligence: sunk at the Rift, and back at the Scrapgate, the Breaker and the Tollgate
  it('bring the ship the gate’s own card names, and never the same one twice', () => {
    const names: string[] = [];
    for (const script of ['rift', 'breaker', 'tollgate']) {
      const w = gate(script), said = [w.comms!.def.text, w.comms!.def.cargo].join(' ');
      const r = fight(w);
      expect(r.ship, script).not.toBe('');
      expect(r.told, script).toBe(true);
      if (script !== 'tollgate') expect(said, script).toContain(r.ship);
      names.push(r.ship);
    }
    expect(new Set(names).size).toBe(names.length);
    expect(names.join()).not.toContain('Patience');
  });

  it('bring the three pickets the Scrapgate’s card promises, and nothing bigger', () => {
    const r = fight(gate('scrapgate'));
    expect(r.ship).toBe('');
    expect(r.hulls).toEqual(['picket', 'picket', 'picket']);
  });

  it('are remembered by Ashgrove: fire on his ship at the Rift, and he doesn’t thank her for her manners at Dusk Mark', () => {
    const w = gate('rift');
    fight(w);
    expect(w.flags.has('ashgrove_crossed')).toBe(true);
  });
});

describe('a memory’s announcement', () => {
  // it came a second after she had read it, wherever a fight had held the notices back and the card opened first (the archive's is the one left)
  it('is dropped once the memory itself has opened', () => {
    const w = new World(11, { mode: 'breakout', sortie: { ...sortieDef(journeyAtHub(7)), pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, thren: 0, calloway: Infinity } });
    const def = CARD_BY_ID.story_wake!, log: string[] = [];
    // (past the arrival's hush, when notices wait)
    hold(w, 12, { x: 0, z: 0 });
    w.events.length = 0;
    w.events.push({ type: 'storyNotice', tone: 'teal', headline: 'Another', reason: 'being shown' }, { type: 'storyNotice', tone: 'teal', ...def.herald! });
    w.step(STEP, NO);
    w.openComms(def);
    w.answer('close');
    for (let i = 0; i < 20 / STEP; i++) { w.ship.invuln = 99; w.step(STEP, NO); for (const e of w.events.splice(0)) if (e.type === 'storyNotice') log.push(e.headline); }
    expect(log).toContain('Another');
    expect(log).not.toContain(def.herald!.headline);
  });
});

// (she rang with it at the Slow Door until 1 January 2027, four systems after "go home", in the middle of Doris's secret)
describe('Calloway’s clean name', () => {
  const call = CARD_BY_ID.story_calloway_narrows!;

  it('comes with her first call, at the Narrows, and is no card of its own on the road', () => {
    expect(call.choices.find((c) => c.id === 'take')!.win!.flag).toContain('owes_calloway');
    expect(SCRIPT.some((r) => 'card' in r.do && r.do.card === 'offer_identity')).toBe(false);
  });

  it('gets her past Ashgrove at the Rift, who knows who she is and can’t say so', () => {
    const look = (flags: string[]) => {
      const def = CARD_BY_ID.rift_checkpoint!;
      const ctxOf = { levels: {}, plates: 4, flags: new Set(flags), cyrite: 60, fuel: 10, need: 5, supplies: 5, heat: 0, standing: {}, fitted: new Set<string>(), notice: {} } as never;
      return Object.fromEntries(def.choices.map((c) => [c.id, choiceView(c, def, ctxOf, 0)]));
    };
    const shown = (flags: string[]) => CARD_BY_ID.rift_checkpoint!.choices.filter((c) => !c.show || condOk(c.show, { flags: new Set(flags) } as never)).map((c) => c.id);
    expect(shown(['owes_calloway'])).toEqual(['papers', 'talk', 'run', 'fight']);
    expect(shown([])).toEqual(['codes', 'talk', 'run', 'fight']);
    // it always works: there are no odds on it
    expect(look(['owes_calloway']).papers!.ok).toBe(true);
    expect(CARD_BY_ID.rift_checkpoint!.choices.find((c) => c.id === 'papers')!.odds).toBeUndefined();
  });

  it('is what she owes at the last gate, however the game was closed in between', () => {
    const pays = (d: Dossier, flags: string[]) => finaleCard(d, { beaten: 0, caught: 0 } as never, flags).choices.some((c) => c.id === 'owe');
    const d = newDossier();
    study(d, [{ id: call.id, choice: 'take' }] as never, false, 3);
    expect(d.took).toEqual(['offer_identity']);
    expect(pays(d, [])).toBe(true);
    // (answered, saved and opened again at the Narrows: the flag is all that is left)
    expect(pays(newDossier(), ['owes_calloway'])).toBe(true);
    const no = newDossier();
    study(no, [{ id: call.id, choice: 'name' }] as never, false, 3);
    expect(no.took).toEqual([]);
    expect(no.told).toBe(1);
    expect(pays(no, [])).toBe(false);
  });
});

describe('a gate’s card and what its Sentinel has to say first', () => {
  // the Tollgate, 1 January 2027: whose name is on the order is the one new thing there, and it came after she had met his daughter, or never
  const tollgate = (fast: boolean): string[] => {
    const j = journeyAtHub(7, undefined, 'yards');
    j.status = 'sortie';
    j.at = j.chart.systems.find((s) => scriptKey(j.chart, s) === 'tollgate')!.id;
    const w = new World(11, { mode: 'breakout', sortie: { ...sortieDef(j), pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, place: null, thren: 0, calloway: Infinity }, carry: j.carry });
    const out: string[] = [], g = w.bk!.lane, d = Math.hypot(g.x, g.z);
    for (let i = 0; i < 60 / STEP && !out.includes('card story_tollgate'); i++) {
      // (well inside the distance her card opens at from the first second, or held off it)
      const back = fast ? 200 : 380;
      w.ship.x = g.x - (g.x / d) * back; w.ship.z = g.z - (g.z / d) * back; w.ship.vx = w.ship.vz = 0; w.ship.invuln = 99;
      w.step(STEP, NO);
      for (const e of w.events.splice(0)) if (e.type === 'ping') out.push(e.id);
      if (w.comms) { out.push(`card ${w.comms.def.id}`); break; }
    }
    return out;
  };
  it('the Governor calls once Norman has said whose name is on the order, never over him', () => {
    for (const fast of [false, true]) {
      const out = tollgate(fast);
      expect(out.indexOf('cue_tg_sentinel'), out.join(' ')).toBeGreaterThanOrEqual(0);
      expect(out.at(-1)).toBe('card story_tollgate');
      expect(out.indexOf('cue_tg_sentinel')).toBeLessThan(out.indexOf('card story_tollgate'));
    }
  });
});
