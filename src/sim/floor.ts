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
// Voices and Signals do not go out when they are made. The world hands them to the floor at the end of each step,
// and the floor lets them out one at a time on each of its two channels (the radio at the bottom, a notice low in
// the middle): never over a card, never two voices or two notices at once, a Voice only once the last one has been
// read, and no Voice in the quiet window after a Moment (a Signal may go out in it: it names what just happened).
// The two channels do not wait on each other, so a run of notices never holds a voice back (owner, 28 November
// 2026: "voice messages are out of sync with the game"). Lines keep their order on each channel. A line of chatter
// that waited too long is dropped; a story line never is; a line said because she is somewhere or something just
// happened (REACTIVE) goes ahead of the queue, and is dropped if it could not be said while it was still true. Plain data, so the pilots and the tests hear exactly what a player would.

export const FLOOR = {
  /** Seconds between the starts of two radio lines, at least. */
  gap: 6,
  /** In a hub system, seconds between the starts of two lines that are not a reply, a hand-over cue or tied to an event: the
   *  story is told as she flies it, not in one breath (owner, 5 December 2026: "bombarded with messages… all compressed together"). */
  spaced: 20,
  /** Seconds a radio line holds the radio past its time on screen (`lineSecs`): a breath before the next; a Signal holds the notice channel for `signal`, its time on screen (ui/notify.ts SECS). */
  hold: 1.5,
  signal: 5,
  /** Seconds of calm a story line made before a fight waits for once the fight ends: a story line is heard, never read under fire (owner, 4 December 2026: "hard to read whats going on with the radio"). */
  calm: 6,
  /** Seconds a story line waits for that calm at the most: a relay under fire or a chase that never lets up still hears it, before the jump. */
  fight: 20,
  /** Seconds of quiet after a Moment closes: no Voice, no new Moment. */
  quiet: 15,
  /** Seconds between two Moments, unless the second answers the first (a chained follow-up). */
  moments: 20,
  /** Seconds a line of chatter (not story) may wait before it is dropped. */
  stale: 25,
  /** Seconds a notice may wait: it says what is true now, so one that waited longer is out of date and is dropped (owner, 23 November 2026: "messages often outdated, stacked"). A notice the story tells is kept. */
  signalStale: 12,
  /** Seconds a line tied to an event (a patrol's challenge, a warning, a wave inbound) may wait: it is said in step with the event or not at all. */
  live: 6,
  /** Seconds after a road arrival that nothing is said but the scan: the camera's sweep over the new system and its title (render/sector.ts) play first. */
  arrival: 9,
  /** Seconds after a card closes in which a Voice made by its answer is a reply: it skips the quiet window and the gap, and waits only for the line on screen. Raiders answer a refusal; Sam answers a fitted launcher. A card's own answer lines (`radio_`) are replies at any delay. */
  reply: 3,
} as const;

/** The one Signal the arrival lets through: it is the title card's last line while the camera sweeps (ui/hud.ts). */
/** Seconds of a fresh radio line a card waits for, at the most (Floor.blocksCard): a glance, never a wait. */
export const CARD_READ = 3;

export const SCAN_LINE = 'Scanning for transmissions';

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
interface Line { ev: Held; kind: Kind; at: number; keep: boolean; reply: boolean; live: boolean; hot: boolean; calm: boolean; scene: boolean }

/** Lines said because something just happened (sim/traffic, stage, mission, den, gantry, claim rules), not because the story reached them. */
const REACTIVE = /^(relay_|patrol|traffic_|say_|warn_|mis_|gantry_|den_|claim_|seed_studied|paint_bay|depot_hail|swarm_warn_)/;
/** The opening lesson's lines (sim/tutor.ts, `train_`): each is said when the lesson reaches its step or the raiders strike, so it goes ahead of the gap; a story line is never dropped. A later beat of the same voice (`_1`) waits its turn. */
const LESSON = /^train_.*[^\d]$/;
/** Lines of colour tied to no moment (a hauler through a lane just opened): said when there is room, dropped like chatter when there is none. */
const COLOUR = /^lane_open/;
/** The Continuance's public broadcasts (content/script/broadcasts.ts `cps_`). */
const BROADCAST = /^(story_|say_)?cps_/;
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

const CHATTER_IDS = new Set(CHATTER.map((c) => c.id));

/** A radio line's weight (see `Weight`). */
export function weightOf(e: { id: string; caller: string }): Weight {
  if (e.caller === 'core') return 'core';
  // (and the Continuance's public broadcasts: the band's talk, in the log; owner 5 December 2026, too much radio to follow)
  if (CHATTER_IDS.has(e.id) || COLOUR.test(e.id) || BROADCAST.test(e.id)) return 'chatter';
  // the story's people: the script's rows, a card's answer lines, the opening's lessons, and Calloway wherever she speaks
  // (a gate's Sentinel speaks for the gate: a story voice)
  if (e.caller === 'sentinel') return 'story';
  if (e.caller === 'calloway' || (e.caller !== 'unknown' && /^(story|scene|cue|say|radio|train)_/.test(e.id))) return 'story';
  return 'minor';
}
/** Whether an event is a Voice or a Signal the floor paces, and which. */
const kindOf = (e: GameEvent): Kind | null => (e.type === 'ping' ? 'voice' : e.type === 'storyNotice' ? 'signal' : null);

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
  /** The script row last said (its ping id without the prefix): a line that answers it goes next. */
  private lastRow = '';
  private quietUntil = -Infinity;
  private momentClosed = -Infinity;
  private momentOpen = false;
  /** When the floor last saw a fight: a story line waits for FLOOR.calm seconds past it. */
  private lastFight = -Infinity;
  /** The arrival's hush (FLOOR.arrival): set by the world each step while it lasts. No line but the scan, no Moment. */
  hush = false;
  /** A fight is on: set by the world each step. A story line made before it waits it out; one made in it (an urgent script row) is part of it. */
  fight = false;
  /** A card is due next (set by the world each step): only a story line may go out ahead of it, never chatter or a line said because something happened. */
  cardDue = false;
  /** In a hub system: lines are spread out (FLOOR.spaced). */
  spaced = false;
  /** Lines already let out, so a later take does not hold them again. */
  private out = new WeakSet<object>();
  /** Every line let out, in order, with its time: what the budget test reads. */
  readonly log: Array<{ t: number; kind: Kind | 'moment' | 'close'; id: string; reply?: boolean; wait?: number; /** Said as the answer to what she just did, or while a Sentinel waits on it: no hub spacing. */ close?: boolean }> = [];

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
      this.q.push({ ev, kind, at: now, keep: ev.type === 'storyNotice' ? !!ev.main || ev.headline === SCAN_LINE : !(ev.type === 'ping' && (CHATTER_IDS.has(ev.id) || reactive(ev) || COLOUR.test(ev.id))), reply, live: reactive(ev), hot: reactive(ev) || (ev.type === 'ping' && LESSON.test(ev.id)), calm: !this.fight, scene: ev.type === 'ping' && SCENE.test(ev.id) });
      events.splice(i--, 1);
    }
  }

  /** Let the next line out if the floor is free. Lines keep the order they were made in: the story is told in order. */
  step(now: number, free: boolean): Held | null {
    if (this.fight) this.lastFight = now;
    this.q = this.q.filter((l) => (l.live ? now - l.at < FLOOR.live : l.keep || now - l.at < (l.kind === 'signal' ? FLOOR.signalStale : FLOOR.stale)));
    if (!free || this.momentOpen || !this.q.length) return null;
    // each channel lets one out at a time: a line waits only for a line of its own kind on screen
    const open = (l: Line) => (l.ev.type === 'ping' && over(l.ev.id)) || now >= (l.kind === 'voice' ? this.floorUntil : this.signalUntil);
    const q = this.q.filter((l) => open(l) && !(this.cardDue && l.kind === 'voice' && (!l.keep || l.live)));
    if (!q.length) return null;
    // a line tied to an event goes ahead of the queue, the gap and a card's quiet: it names what is happening now, so later is wrong
    const hot = this.hush ? undefined : q.find((l) => l.hot);
    // a story line made in calm waits out a fight that began after it, and FLOOR.calm seconds past it, so it is heard, not missed under
    // fire (the script holds its own rows in a fight: sim/script.ts); the lines after it go on. A reply is said at once, and no line
    // waits longer than FLOOR.fight
    const waits = (l: Line) => now - this.lastFight < FLOOR.calm && l.kind === 'voice' && l.keep && l.calm && !l.reply && now - l.at < FLOOR.fight;
    // (one turn of a conversation follows the line it answers, in a hub too: ADA-1 on Ilse came after Brook's plea, 25 December 2026)
    // a line made as she did something (docked, finished a place, closed a card) answers it: a hub's spacing is for the story told as
    // she flies, not for the reply to what she just did (owner, 11 December 2026: waits with nothing said after the dock and the paper)
    // (so does what someone says of a job as it ends, whenever a fight lets them say it)
    const answers = (l: Line) => (l.ev.type === 'ping' && !!l.ev.answer) || (l.at >= this.acted - 0.5 && l.at - this.acted < 3);
    const cue = this.hush ? undefined : q.find((l) => l.ev.type === 'ping' && (over(l.ev.id) || CUE.test(l.ev.id)));
    const reply = this.hush ? undefined : q.find((l) => l.reply);
    // ...and goes ahead of older story lines: she has just reached the ferry, so Ossie speaks now, not after three lines about elsewhere
    // (owner, 19 December 2026: Lantern Mile's ring was shown before Ossie had said a word about his chart)
    const act = this.hush ? undefined : q.find((l) => l.kind === 'voice' && answers(l) && !waits(l));
    // the next turn of the conversation on the radio: news that was waiting does not come between a line and its answer (Oduya on what was done
    // to Kessel waited behind the Night Shift, and the council's card overtook it; 25 December 2026)
    const turn = this.hush ? undefined : q.find((l) => l.ev.type === 'ping' && !!l.ev.lead && l.ev.lead === this.lastRow && !waits(l));
    const pick = cue ?? reply ?? hot ?? turn ?? act ?? (this.hush ? q.find((l) => l.ev.type === 'storyNotice' && l.ev.headline === SCAN_LINE) : q.find((l) => !waits(l)));
    if (!pick) return null;
    if (pick.kind === 'voice' && !pick.reply && pick !== cue && ((now < this.quietUntil && !pick.hot) || (!pick.hot && !pick.scene && !this.rush && now - this.lastVoice < (this.spaced && !answers(pick) ? FLOOR.spaced : FLOOR.gap)))) return null;
    this.q.splice(this.q.indexOf(pick), 1);
    // (chatter is a call sign for CHATTER_SECS, its words in the log: the story's next line does not wait out a gap for it)
    if (pick.kind === 'voice') { const p = pick.ev as Extract<Held, { type: 'ping' }>; this.lastRow = p.id.slice(p.id.indexOf('_') + 1); if (weightOf(p) !== 'chatter') this.lastVoice = now; this.floorUntil = now + (weightOf(p) === 'chatter' ? CHATTER_SECS : lineSecs(p.gist ?? p.text)) + FLOOR.hold; }
    else this.signalUntil = now + FLOOR.signal;
    this.log.push({ t: now, kind: pick.kind, id: pick.ev.type === 'ping' ? pick.ev.id : pick.ev.headline, wait: now - pick.at, ...(pick.reply ? { reply: true } : {}), ...(pick.kind === 'voice' && (this.rush || answers(pick)) ? { close: true } : {}) });
    this.out.add(pick.ev);
    return pick.ev;
  }

  /** A card went up. */
  opened(now: number, id: string): void {
    this.momentOpen = true;
    this.log.push({ t: now, kind: 'moment', id });
  }

  /** The card came down: the quiet window starts. */
  closed(now: number): void {
    if (!this.momentOpen) return;
    this.momentOpen = false;
    this.momentClosed = now;
    this.log.push({ t: now, kind: 'close', id: '' });
    this.acted = now;
    this.quietUntil = Math.max(this.quietUntil, now + FLOOR.quiet);
    this.floorUntil = Math.max(this.floorUntil, now + 1);
    this.signalUntil = Math.max(this.signalUntil, now + 1);
  }

  /** Whether a new Moment may go up: nothing open, and the gap since the last one has passed. */
  mayMoment(now: number, gap: number = FLOOR.moments): boolean {
    return !this.hush && !this.momentOpen && now - this.momentClosed >= gap;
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
  busy(now: number, job = false): boolean { return this.hush || (!job && this.holding) || now < this.floorUntil || now < this.signalUntil; }

  /**
   * Whether a card must wait a moment: only the arrival's hush, or a radio line that went up under CARD_READ s ago. A card never
   * waits for lines still queued, nor for a long line to run out: what she does moves the story, the radio only tells it (owner,
   * 14 December 2026: "radio messages are sometimes blockers… please don't make this like that"). The lines it overtakes follow it.
   */
  blocksCard(now: number): boolean { return this.hush || (now < this.floorUntil && now - this.lastVoice < CARD_READ); }

  /** A scene was skipped: the radio is free at once (what was said before it stays in the log). */
  cut(now: number): void { this.floorUntil = Math.min(this.floorUntil, now); this.quietUntil = Math.min(this.quietUntil, now); this.lastVoice = -Infinity; }

  /** A radio line is on screen: a card waits for it to be read, never cuts it off. */
  speaking(now: number): boolean { return now < this.floorUntil; }

  /** Whether a radio line whose id passes `test` is still waiting. */
  pending(test: (id: string) => boolean): boolean { return this.q.some((l) => l.ev.type === 'ping' && test(l.ev.id)); }

  /** Lines still waiting. */
  get waiting(): number { return this.q.length; }
}
