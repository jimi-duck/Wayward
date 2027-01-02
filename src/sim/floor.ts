import { SHORT } from '../content/script/short';
import { CHATTER } from '../content/chatter';
import type { GameEvent } from './events';

// ── the floor: one voice at a time ───────────────────────────────────────
// Every message the player is told falls into one of four kinds (docs/DESIGN-GUIDELINES.md, "One voice at a time"):
//
//   Moment   a card that pauses the world: a turn in the story to read or decide. The desk and the script open them;
//            the floor keeps them apart and gives each a quiet window after it.
//   Voice    a person on the radio: one line (`ping`).
//   Signal   the state just changed: a short notice (`storyNotice`).
//   Ambient  what is true now: the objective, the HUD, the scope. Never queued, never interrupts.
//
// Voices and Signals do not go out when they are made. The world hands them to the floor at the end of each step, and the
// floor lets them out one at a time. In the Story past Cerro (`spaced`) everything shares one queue (owner, 1 January 2027:
// "too many pop up and message and too much going on from one jump to the next"):
//
//   · nothing at all for FLOOR.arrival seconds after a jump;
//   · a line nobody prompted waits FLOOR.spaced seconds after the last message of any kind;
//   · what answers her waits only for what is on screen: a reply to a card, the line of the place she is at, the next turn of a
//     conversation, a warning in a fight, a notice of what just changed;
//   · a big moment (`big`) has FLOOR.big seconds to itself;
//   · talk waits for a fight to finish, however long it is;
//   · a story line that has waited FLOOR.late seconds has missed its moment: it goes in the log, unsaid.
//
// The opening at Cerro and the Arcade keep the radio and the notices on a channel each, so a lesson's line comes as she does the
// thing it teaches. A card never waits for the radio (`blocksCard`). Plain data, so the pilots and the tests hear exactly what a
// player would.

export const FLOOR = {
  /** Seconds between the starts of two radio lines, at least, at Cerro and in the Arcade. */
  gap: 6,
  /** In the Story past Cerro: seconds a line nobody prompted waits after the last message of any kind, a notice and a card closing
   *  included (owner, 5 December 2026: "bombarded with messages… all compressed together"; 1 January 2027: one queue for everything). */
  spaced: 20,
  /** Seconds of nothing after a big moment (a card or a line marked `big`: Ada's recording, the ring, Doris's secret, Sam taken): only a
   *  fight's warnings. */
  big: 20,
  /** Seconds a story line may wait for its turn, not counting a fight: past it its moment has gone, and it is in the log, unsaid. */
  late: 40,
  /** Seconds a radio line holds the radio past its time on screen (`lineSecs`): a breath before the next; a Signal holds the notice channel for `signal`, its time on screen (ui/notify.ts SECS). */
  hold: 1.5,
  signal: 5,
  /** Seconds of calm a story line made before a fight waits for once the fight ends: a story line is heard, never read under fire (owner, 4 December 2026: "hard to read whats going on with the radio"). */
  calm: 6,
  /** Seconds of quiet after a Moment closes: no Voice, no new Moment. */
  quiet: 15,
  /** Seconds between two Moments, unless the second answers the first (a chained follow-up). */
  moments: 20,
  /** Seconds a line of chatter (not story) may wait before it is dropped. */
  stale: 25,
  /** Seconds a notice may wait: it says what is true now, so one that waited longer is out of date and is dropped (owner, 23 November 2026: "messages often outdated, stacked"). A notice the story tells (`main`) is kept. */
  signalStale: 12,
  /** Seconds a line tied to an event (a patrol's challenge, a warning, a wave inbound) may wait: it is said in step with the event or not at all. */
  live: 6,
  /** Seconds after a road arrival that nothing is said: the camera's sweep over the new system and its title (render/sector.ts), and a look round. */
  arrival: 10,
  /** Seconds after a card closes in which a Voice made by its answer is a reply: it skips the quiet window and the gap, and waits only for the line on screen. Raiders answer a refusal; Sam answers a fitted launcher. A card's own answer lines (`radio_`) are replies at any delay. */
  reply: 3,
} as const;

/** Seconds of a fresh radio line a card waits for, at the most (Floor.blocksCard): a glance, never a wait. */
export const CARD_READ = 3;

/** Seconds a radio line is on screen: long enough to read in flight, with an eye on the ship (owner, 4 December 2026: lines too quick to read). */
export function lineSecs(text: string): number {
  return 3.5 + 0.4 * text.split(/\s+/).filter(Boolean).length;
}

/** Seconds a line of chatter holds the radio: its call sign only, the words go to the log. */
export const CHATTER_SECS = 3;

/**
 * How a radio line is drawn (ui/radio.ts): the one voice in flight is ADA-1, aboard (`core`); a person of the story leaves a message
 * (`story`: their face and name, the gist, the whole of it in the log); a line said because something just happened is small and plain
 * (`minor`); talk on the band is a call sign only, its words in the log (`chatter`).
 */
export type Weight = 'core' | 'story' | 'minor' | 'chatter';


export type Kind = 'voice' | 'signal';
type Held = Extract<GameEvent, { type: 'ping' }> | Extract<GameEvent, { type: 'storyNotice' }>;
interface Line { ev: Held; kind: Kind; at: number; keep: boolean; reply: boolean; live: boolean; hot: boolean; calm: boolean; scene: boolean; /** Seconds a fight has held it. */ held: number }

/** Lines said because something just happened (sim/traffic, stage, mission, den, gantry, claim rules), not because the story reached them. */
const REACTIVE = /^(relay_|cover_|patrol|traffic_|say_|warn_|mis_|gantry_|den_|claim_|seed_studied|swarm_warn_)/;
/** The opening lesson's lines (sim/tutor.ts, `train_`): each is said when the lesson reaches its step or the raiders strike, so it goes ahead of the gap; a story line is never dropped. A later beat of the same voice (`_1`) waits its turn. */
const LESSON = /^train_.*[^\d]$/;
/** The government's public broadcasts (content/script/broadcasts.ts `cps_`): small, and their words are shown. They are only ever about her. */
const BROADCAST = /^(story_|say_)?cps_/;
/** What a gate's Sentinel says as she stands in its ring (sim/relaywake.ts): part of what she is doing. */
const SENTINEL_SAYS = /^sentinel_/;
/** A turn in a conversation (sim/script.ts `scene`): it follows the line before it once that is read, without the gap. */
const SCENE = /^scene_/;
/** A line the scene she is in waits on (sim/script.ts CUES): next on the floor, ahead of the queue, the gap and a card's quiet. */
const CUE = /^cue_/;
/** A notice's kind, for replacing one still waiting: its first two words ("Jump Gate holding" and "Jump Gate open" are one kind). */
const family = (headline: string): string => (/^(Relay |Mast awake)/.test(headline) ? 'Sentinel stage' : headline.split(/\s+/).slice(0, 2).join(' ').toLowerCase());
const reactive = (e: Held): boolean => e.type === 'ping' && REACTIVE.test(e.id);
/** The player asked ADA-1 (World.askAda): she answers at once, over whatever is on the radio. */
const ASK = /^ask_/;
/** A warning of what is about to happen (`now_`): said over whatever is on the radio, at once, or it comes after the thing it warns of. */
const NOW = /^now_/;
const over = (id: string): boolean => ASK.test(id) || NOW.test(id);
/** A line's script row (its ping id without the prefix), and the row it answers, if it is a turn of a conversation. */
const rowOf = (e: Held): string => (e.type === 'ping' ? e.id.slice(e.id.indexOf('_') + 1) : '');
const leadOf = (e: Held): string => (e.type === 'ping' ? e.lead ?? '' : '');

const CHATTER_IDS = new Set(CHATTER.map((c) => c.id));

/** A radio line's weight (see `Weight`). */
export function weightOf(e: { id: string; caller: string }): Weight {
  if (e.caller === 'core') return 'core';
  if (CHATTER_IDS.has(e.id)) return 'chatter';
  // (a name on the screen with no words told her nothing, 23 times a trip: the few broadcasts left are said, small; owner, 1 January 2027)
  if (BROADCAST.test(e.id)) return 'minor';
  // the story's people: the script's rows, a card's answer lines, the opening's lessons, and Calloway wherever she speaks
  // (a gate's Sentinel speaks for the gate: a story voice)
  if (e.caller === 'sentinel') return 'story';
  if (e.caller === 'calloway' || (e.caller !== 'unknown' && /^(story|scene|cue|say|radio|train|now_patrol)_/.test(e.id))) return 'story';
  return 'minor';
}
/** Whether an event is a Voice or a Signal the floor paces, and which. */
const kindOf = (e: GameEvent): Kind | null => (e.type === 'ping' ? 'voice' : e.type === 'storyNotice' && !e.corner ? 'signal' : null);

export class Floor {
  private q: Line[] = [];
  /** A scene is waiting on the lines in the queue (a Sentinel listening, its question held for them): they follow each other with no gap,
   * so she is never left with nothing on screen (owner, 11 December 2026). */
  rush = false;
  /** The radio switched off: every Voice is dropped as it is made (tests/radiooff.test.ts: the Story must play the same without it). */
  mute = false;
  /** When she last did something the story answers (docked, finished a story place, closed a card). */
  private acted = -Infinity;
  /** The radio is busy until then (a line on screen), and the notice channel until `signalUntil`. */
  private floorUntil = -Infinity;
  private signalUntil = -Infinity;
  private lastVoice = -Infinity;
  /** When the last message of any kind went out, or a card closed. */
  private lastAny = -Infinity;
  /** A big moment has the floor to itself until then (FLOOR.big), and whether the card on the table is one. */
  private bigUntil = -Infinity;
  private bigCard = false;
  /** The last step's time: a fight's share of a line's wait is counted in steps. */
  private stepped = -Infinity;
  /** The script row last said (its ping id without the prefix): a line that answers it goes next. */
  private lastRow = '';
  /** A cue is on screen until then. */
  private cueUntil = -Infinity;
  private quietUntil = -Infinity;
  private momentClosed = -Infinity;
  private momentOpen = false;
  /** When the floor last saw a fight: a story line waits for FLOOR.calm seconds past it. */
  private lastFight = -Infinity;
  /** The arrival's hush (FLOOR.arrival): set by the world each step while it lasts. No line, no notice, no Moment. */
  hush = false;
  /** A fight is on: set by the world each step. A story line made before it waits it out; one made in it (an urgent script row) is part of it. */
  fight = false;
  /** A card is due next (set by the world each step): only a story line may go out ahead of it, never chatter or a line said because something happened. */
  cardDue = false;
  /** In the Story past Cerro: one queue for everything, spread out (FLOOR.spaced). Set by the world each step. */
  spaced = false;
  /** Lines already let out, so a later take does not hold them again. */
  private out = new WeakSet<object>();
  /** Every line let out, in order, with its time: what the budget test reads. */
  readonly log: Array<{ t: number; kind: Kind | 'moment' | 'close'; id: string; reply?: boolean; wait?: number; /** It answers something (what she just did, the line before it, a Sentinel waiting): no spacing. */ close?: boolean }> = [];

  /** Take the Voices and Signals out of a step's events (in place) into the queue. */
  take(events: GameEvent[], now: number): void {
    if (events.some((e) => e.type === 'docked' || e.type === 'placeDone')) this.acted = now;
    for (let i = 0; i < events.length; i++) {
      const e = events[i]!, kind = kindOf(e);
      if (!kind || this.out.has(e)) continue;
      const ev = e as Held;
      if (this.mute && kind === 'voice') { events.splice(i--, 1); continue; }
      // a long line said in flight has a short version (content/script/short.ts): shown, the whole kept for the log
      if (ev.type === 'ping' && !ev.gist && SHORT[ev.text]) ev.gist = SHORT[ev.text];
      // a card's own answer lines (World.radioLines `radio_`, from Outcome.radio) are replies whatever their delay: they keep the time the card set
      const reply = kind === 'voice' && !this.momentOpen && (now - this.momentClosed < FLOOR.reply || (ev.type === 'ping' && ev.id.startsWith('radio_')));
      // a notice replaces one of its own kind still waiting ("Jump Gate holding", then "Jump Gate open"): only the news is told
      if (ev.type === 'storyNotice') { const k = family(ev.headline); this.q = this.q.filter((l) => !(l.ev.type === 'storyNotice' && !l.ev.main && family(l.ev.headline) === k)); }
      this.q.push({ ev, kind, at: now, keep: ev.type === 'storyNotice' ? !!ev.main : !(ev.type === 'ping' && (CHATTER_IDS.has(ev.id) || reactive(ev))), reply, live: reactive(ev), hot: reactive(ev) || (ev.type === 'ping' && LESSON.test(ev.id)), calm: !this.fight, scene: ev.type === 'ping' && SCENE.test(ev.id), held: 0 });
      events.splice(i--, 1);
    }
  }

  /** Let the next line out if the floor is free. Lines keep the order they were made in: the story is told in order. */
  step(now: number, free: boolean): Held | null {
    const dt = this.stepped > -Infinity ? Math.max(0, now - this.stepped) : 0;
    this.stepped = now;
    if (this.fight) this.lastFight = now;
    // a story line made in calm waits out a fight that began after it, and FLOOR.calm seconds past it, so it is heard, not missed under
    // fire (the script holds its own rows in a fight: sim/script.ts); the lines after it go on. A reply is said at once
    const fought = now - this.lastFight < FLOOR.calm;
    const waits = (l: Line) => fought && l.kind === 'voice' && l.keep && l.calm && !l.reply;
    for (const l of this.q) if (waits(l)) l.held += dt;
    this.sweep(now);
    if (!free || this.momentOpen || !this.q.length) return null;
    // the player's own question to ADA-1 and a warning of what is about to happen go over anything
    const urgent = this.q.find((l) => (l.ev.type === 'ping' ? over(l.ev.id) : !!l.ev.now) && !(this.hush && !(l.ev.type === 'ping' && ASK.test(l.ev.id))));
    if (urgent) return this.say(urgent, now, true);
    if (this.hush) return null;
    // one queue in the Story; at Cerro and in the Arcade a line waits only for a line of its own kind on screen
    const onScreen = Math.max(this.floorUntil, this.signalUntil);
    const open = (l: Line) => now >= (this.spaced ? onScreen : l.kind === 'voice' ? this.floorUntil : this.signalUntil);
    const q = this.q.filter((l) => open(l) && !(now < this.bigUntil && !l.hot) && !(this.cardDue && l.kind === 'voice' && (!l.keep || l.live)));
    if (!q.length) return null;
    // a line tied to an event goes ahead of the queue, the gap and a card's quiet: it names what is happening now, so later is wrong
    const hot = q.find((l) => l.hot);
    // (one turn of a conversation follows the line it answers, in a hub too: ADA-1 on Ilse came after Brook's plea, 25 December 2026)
    // a line made as she did something (docked, finished a place, closed a card) answers it: the spacing is for the story told as
    // she flies, not for the reply to what she just did (owner, 11 December 2026: waits with nothing said after the dock and the paper)
    // (so does what someone says of a job as it ends, whenever a fight lets them say it)
    const answers = (l: Line) => (l.ev.type === 'ping' && (!!l.ev.answer || SENTINEL_SAYS.test(l.ev.id))) || (l.at >= this.acted - 0.5 && l.at - this.acted < 3);
    const cue = q.find((l) => l.ev.type === 'ping' && CUE.test(l.ev.id));
    const reply = q.find((l) => l.reply);
    // ...and goes ahead of older story lines: she has just reached the ferry, so Ossie speaks now, not after three lines about elsewhere
    // (owner, 19 December 2026: Lantern Mile's ring was shown before Ossie had said a word about his chart)
    const act = q.find((l) => l.kind === 'voice' && answers(l) && !waits(l));
    // the next turn of the conversation on the radio: news that was waiting does not come between a line and its answer (Oduya on what was done
    // to Kessel waited behind the Night Shift, and the council's card overtook it; 25 December 2026)
    const turn = q.find((l) => !!leadOf(l.ev) && leadOf(l.ev) === this.lastRow && !waits(l));
    // what just changed, before anybody talks about it
    const news = this.spaced ? q.find((l) => l.kind === 'signal') : undefined;
    const pick = cue ?? reply ?? hot ?? turn ?? news ?? act ?? q.find((l) => !waits(l));
    if (!pick) return null;
    const prompted = pick.kind === 'signal' || pick === cue || pick.reply || pick.hot || pick === turn || pick.scene || this.rush || answers(pick);
    if (pick.kind === 'voice' && pick !== cue && !pick.reply && !pick.hot) {
      if (now < this.quietUntil) return null;
      if (this.spaced ? !prompted && now - this.lastAny < FLOOR.spaced : !pick.scene && !this.rush && now - this.lastVoice < FLOOR.gap) return null;
    }
    return this.say(pick, now, prompted);
  }

  /** A line goes out. */
  private say(l: Line, now: number, prompted: boolean): Held {
    this.q.splice(this.q.indexOf(l), 1);
    // (chatter is a call sign for CHATTER_SECS, its words in the log: the story's next line does not wait out a gap for it)
    if (l.ev.type === 'ping') {
      const p = l.ev, band = weightOf(p) === 'chatter', secs = band ? CHATTER_SECS : lineSecs(p.gist ?? p.text);
      this.lastRow = rowOf(p);
      if (!band) this.lastVoice = this.lastAny = now;
      this.floorUntil = now + secs + FLOOR.hold;
      if (CUE.test(p.id)) this.cueUntil = this.floorUntil;
      if (p.big) this.bigUntil = now + secs + FLOOR.big;
    } else { this.signalUntil = now + FLOOR.signal; this.lastAny = now; }
    this.log.push({ t: now, kind: l.kind, id: l.ev.type === 'ping' ? l.ev.id : l.ev.headline, wait: now - l.at, ...(l.reply ? { reply: true } : {}), ...(l.kind === 'voice' && prompted ? { close: true } : {}) });
    this.out.add(l.ev);
    return l.ev;
  }

  /**
   * What has waited too long: a line tied to an event, chatter and a passing notice are dropped; a story line past FLOOR.late goes to the log
   * unsaid (the Story past Cerro), and so does what was going to answer it.
   */
  private sweep(now: number): void {
    const story = (l: Line) => l.kind === 'voice' && l.keep && !l.live;
    const late = (l: Line) => this.spaced && story(l) && !l.reply && now - l.at - l.held > FLOOR.late;
    // a turn whose line before it is next, or has just been said, is not late: it follows it
    const inTurn = (l: Line) => { const r = leadOf(l.ev); return !!r && (r === this.lastRow || this.q.some((m) => m !== l && rowOf(m.ev) === r)); };
    for (let gone = this.q.find((l) => late(l) && !inTurn(l)); gone; gone = this.q.find((l) => late(l) && !inTurn(l))) this.skip(gone);
    this.q = this.q.filter((l) => (l.live ? now - l.at < FLOOR.live : l.keep || now - l.at < (l.kind === 'signal' ? FLOOR.signalStale : FLOOR.stale)));
  }

  /** A story line that has missed its moment, and the ones that were going to answer it. */
  private skip(l: Line): void {
    const row = rowOf(l.ev);
    this.q.splice(this.q.indexOf(l), 1);
    this.miss(l);
    for (const n of this.q.filter((m) => !!row && leadOf(m.ev) === row)) if (this.q.includes(n)) this.skip(n);
  }

  /** A card went up (`big`: one of the story's big moments, with a quiet of its own after it). */
  opened(now: number, id: string, big = false): void {
    this.momentOpen = true;
    this.bigCard = big;
    this.log.push({ t: now, kind: 'moment', id });
  }

  /** The card came down: the quiet window starts. */
  closed(now: number): void {
    if (!this.momentOpen) return;
    this.momentOpen = false;
    this.momentClosed = now;
    this.log.push({ t: now, kind: 'close', id: '' });
    this.acted = now;
    this.lastAny = now;
    if (this.bigCard) this.bigUntil = now + FLOOR.big;
    this.bigCard = false;
    this.quietUntil = Math.max(this.quietUntil, now + FLOOR.quiet);
    this.floorUntil = Math.max(this.floorUntil, now + 1);
    this.signalUntil = Math.max(this.signalUntil, now + 1);
  }

  /** Whether a new Moment may go up: nothing open, no big moment still settling, and the gap since the last one has passed. */
  mayMoment(now: number, gap: number = FLOOR.moments): boolean {
    return !this.hush && !this.momentOpen && now >= this.bigUntil && now - this.momentClosed >= gap;
  }

  /** Drop waiting Voices (Sam's lines still waiting when his card opens), by a test on the event. */
  drop(test: (e: Held) => boolean): void {
    this.q = this.q.filter((l) => { const gone = test(l.ev); if (gone) this.miss(l); return !gone; });
  }

  /** Story lines that went unsaid (dropped, overtaken, or still queued at a jump): they go to the log whole (World.unheard). */
  readonly unheard: Array<Extract<Held, { type: 'ping' }>> = [];
  private miss(l: Line): void {
    if (l.kind === 'voice' && l.keep && l.ev.type === 'ping' && !LESSON.test(l.ev.id)) this.unheard.push(l.ev);
  }

  /** The system is left: what is still queued is unsaid, and goes to the log. */
  leave(): void {
    for (const l of this.q) this.miss(l);
    this.q = [];
  }

  /** Story lines still to be said: a card waits for them, so the story keeps its order. A notice never holds a card back: it can follow it
   * (a stream of notices kept Halden's card waiting until she was at the gate, 23 November 2026). */
  get holding(): boolean { return this.q.some((l) => l.keep && l.kind === 'voice'); }

  /** A card waits while a story line is queued or any line is still on screen: it never cuts a voice off. A job's call (`job`) waits only for the arrival's hush and the line on screen: queued notices and radio lines follow it, so a job never waits behind a chain of notices (owner, 13 November 2026: jobs rang 20 s and more after arrival at stops with a zone notice and a story line). */
  busy(now: number, job = false): boolean { return this.hush || (!job && this.holding) || now < this.floorUntil || now < this.signalUntil || now < this.bigUntil; }

  /**
   * Whether a card must wait a moment: only the arrival's hush, or a radio line that went up under CARD_READ s ago. A card never
   * waits for lines still queued, nor for a long line to run out: what she does moves the story, the radio only tells it (owner,
   * 14 December 2026: "radio messages are sometimes blockers… please don't make this like that"). The lines it overtakes follow it.
   */
  blocksCard(now: number): boolean { return this.hush || (now < this.floorUntil && now - this.lastVoice < CARD_READ); }

  /**
   * A gate's card lets these finish: the arrival's hush, and a line the scene waits on (CUE), still to be said or on screen. At the Tollgate its
   * Sentinel says whose name is on the order, and then the Governor calls.
   */
  leadsIn(now: number): boolean { return this.hush || now < this.cueUntil || this.q.some((l) => l.ev.type === 'ping' && CUE.test(l.ev.id)); }

  /** A scene was skipped: the radio is free at once (what was said before it stays in the log). */
  cut(now: number): void { this.floorUntil = Math.min(this.floorUntil, now); this.quietUntil = Math.min(this.quietUntil, now); this.lastVoice = this.lastAny = this.bigUntil = -Infinity; }

  /** A radio line is on screen: a card waits for it to be read, never cuts it off. */
  speaking(now: number): boolean { return now < this.floorUntil; }

  /** Whether a radio line whose id passes `test` is still waiting. */
  pending(test: (id: string) => boolean): boolean { return this.q.some((l) => l.ev.type === 'ping' && test(l.ev.id)); }

  /** Lines still waiting. */
  get waiting(): number { return this.q.length; }
}
