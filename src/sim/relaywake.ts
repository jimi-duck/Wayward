import type { World } from './world';
import type { Alien } from './enemies';
import type { Bulwark } from './field';
import { laneBack, relayKey, relayOf } from './breakout';
import { painted, SAM_RELAY } from './postjump';
import { ADA } from '../content/story';
import { CORE_FIRST, CORE_SHIPS } from '../content/script/core';
import { GATHERING } from '../content/script/threshold';
import { FIRST_ASKS, FIRST_OPENS, FIRST_OPENS_ALONE, FIRST_SENTINEL, rollCall, sentinelFrom, sentinelName, VERDICT, WORD, WORD_FORCED, WORD_TRUSTED } from '../content/sentinels';
import { awakeSentinels, lastReached, passedWord } from './sofar';
import { topSpeed } from './ship';
import { Traffic } from './traffic';
import { wardenRelays } from './evidence';
import { GATES, REACH_RELAYS } from '../content/road';
import { BOARDS, BOARD_AGAIN, BOARD_TRUST, boardAgain, boardAsked, boardFlag, boardForced, boardPick, boardScore, seenOf, type BoardDef } from '../content/board';
import { CARD_BY_ID, type CardDef } from './comms';
import { believes, sentinelRecords } from './hearing';
import { t as tr } from '../i18n';
import {
  ADRIFT_A, ADRIFT_B, ADRIFT_LOOP, ADRIFT_OUT, ADRIFT_TELL, BURIED_HP, BURIED_R, chorusRate, GIVEN_FLAG, GIVEN_R, GUARD_HOLD, GUARD_WAKE, GUARDS,
  HUNGRY_FEED, HUNTED_RATE, JAM_CYCLE, JAM_QUIET, JAM_STRIKE, LANE_LINES, HUB_LANE_LINE, SENTINEL_OPEN, SENTINEL_OVERRIDE, LOUD_FILL, LOUD_KNOT, LOUD_MAX, LOUD_QUIET_RATE, LOUD_STILL,
  SPLIT_MASTS, STARVED, stepUplink, uplinkWave, UPLINK_R, UPLINK_TIME,
  CONNECT_STEPS, CONNECT_T, FORCE_T, FORCE_WAVE_AT, FORCED_HEAT, HEAR_WAIT, JUNO_ACCOUNT, SENTINEL_ASK, SENTINEL_DOUBT, SENTINEL_LOCKOUT, SENTINEL_TRUST, SENTINEL_VOUCHED, SENTINEL_WARNED, TRUST_T, HUB_FORCED, HUB_TRUSTED,
} from './uplink';
import {
  ALLIES, ALLY_LINES, COVER, COVER_DMG, COVER_EVERY, COVER_R, HUNT_PULL, HUNT_SIT, PULSE_CROWD, PULSE_PUSH, PULSE_R, PULSE_SNARE, THRESHOLD_COVER, WAVE_CROWD, waveTier,
  type CoverRow,
} from '../content/waves';
import { dcos, dhypot, dsin } from '../core/dmath';

// ── the Warden relay she wakes ────────────────────────────────────────────
// A road gate's relay (sim/uplink.ts, content/road.ts LEG_RELAYS and REACH_RELAYS): inside its ring the charge runs,
// each stage is told, the first two send a wave, and its twist (buried, adrift, jammed, hungry, loud, chorus, guarded,
// given, refused, split) changes how. One of these lives on the World for each sortie, made new with it (World.begin);
// the World's getters of the same names read it. Moved out of sim/world.ts as it was (2026-11-27): the simulation
// fingerprint (npm run pilot:fingerprint) is the same before and after.

export class RelayWake {
  constructor(private readonly w: World) {}

  /** A road gate's relay that she wakes herself (sim/uplink.ts): every relay but the Narrows', until it is awake. */
  get wakeRelay(): { x: number; z: number } | null {
    const b = this.w.bk;
    if (!b || b.def.script === 'narrows' || this.w.uplink >= 1 || this.w.flags.has(relayKey(b.def)) || (b.def.first && !painted(this.w.flags))) return null;
    // a refused relay she agreed to leave dark (content/road.ts LEG_RELAYS)
    if (b.def.twist === 'refused' && this.w.flags.has(`relay_dark_${b.def.script}`)) return null;
    // in a hub system the relay wakes only once what comes before it is done: its handshake asks about what she has found
    const hub = b.def.hub, at = hub ? hub.needs.findIndex((n) => n.at === 'relay') : -1;
    if (hub && at > 0 && hub.needs.slice(0, at).some((n) => !n.flags.some((f) => this.w.flags.has(f)))) return null;
    return relayOf(b);
  }

  /**
   * The next of this hub's questions she has not answered: opened now. True when it opened. An answer brings the next question itself
   * (its card's `follow`), so this opens the first, and any a wreck or a closed game cut short: the Sentinel would listen for ever for
   * an answer it had never asked for (25 December 2026, a pilot lost its journey to it at Hollowforge).
   */
  private askBoard(): boolean {
    const stop = this.w.bk?.def.hub?.stop, board = stop ? BOARDS.find((x) => x.stop === stop) : undefined;
    if (!board || boardForced(board, this.w.flags)) return false;
    const next = board.cards.find((c) => !this.w.flags.has(boardFlag(c, true)) && !this.w.flags.has(boardFlag(c, false)));
    const card = next ? CARD_BY_ID[next] : undefined;
    if (!next || !card || this.w.followsWith(next)) return false;
    // (it says first what it saw her do in its system's jobs: content/board.ts SEEN)
    const first = !this.w.flags.has(boardAsked(board.stop));
    this.w.flags.add(boardAsked(board.stop));
    const seen = first ? seenOf(board.stop, this.w.flags) : null;
    this.w.openComms(seen ? said(card, seen.line) : card);
    return true;
  }

  /**
   * Its one second chance: she did a job in its system well, did none darkly, and got exactly one answer wrong. It asks that
   * question again, once (owner's jobs review, 11 December 2026). True when it asked.
   */
  private askAgain(board: BoardDef): boolean {
    if (this.w.flags.has(boardAgain(board.stop)) || boardScore(board, this.w.flags) !== BOARD_TRUST - 1) return false;
    const seen = seenOf(board.stop, this.w.flags);
    if (!seen || seen.dark) return false;
    const wrong = board.cards.find((c) => this.w.flags.has(boardFlag(c, false)));
    const card = wrong ? CARD_BY_ID[wrong] : undefined;
    if (!wrong || !card) return false;
    this.w.flags.add(boardAgain(board.stop));
    this.w.flags.delete(boardFlag(wrong, false));
    for (const ch of card.choices) this.w.flags.delete(boardPick(wrong, ch.id));
    // (asked alone: the question after it was already answered)
    this.w.openComms(said({ ...card, choices: card.choices.map((ch) => (ch.win ? { ...ch, win: { ...ch.win, follow: undefined } } : ch)) }, BOARD_AGAIN));
    return true;
  }

  /** She is in the relay's ring and the charge is running. */
  get uplinking(): boolean {
    const rl = this.wakeRelay;
    if (!rl || this.w.phase !== 'play' || this.w.floor.hush) return false;
    // (a convinced Sentinel opens the gate itself, wherever she is)
    if (this.hearing && this.trusted) return true;
    // (a given relay: the locals wake it, and she only has to hold near it)
    return dhypot(this.w.ship.x - rl.x, this.w.ship.z - rl.z) < (this.given ? GIVEN_R : UPLINK_R);
  }

  /** A given relay (content/road.ts LEG_RELAYS) whose locals stand with her: they wake it while she holds near. */
  get given(): boolean {
    return this.w.bk?.def.twist === 'given' && this.w.flags.has(GIVEN_FLAG);
  }

  /** The uplink: inside the relay's ring the charge runs; each stage is told, and the first two send a wave. */
  step(dt: number): void {
    const rl = this.wakeRelay, b = this.w.bk;
    // a woken relay opens the lane: the trade comes through the gate again (a reload of the system finds it open, without the voice)
    if (b && !this.laneOpened && b.def.script !== 'narrows' && relayOf(b) && this.w.flags.has(relayKey(b.def))) this.openLane(this.w.uplink >= 1);
    if (!rl || !b || this.w.phase !== 'play') return;
    this.stepTwist(rl, dt);
    this.stepHunters(rl, dt);
    this.stepPulse(rl);
    this.stepCover(rl, dt);
    // a Sentinel she talks round (sim/uplink.ts, the hearing): the link, its question and its verdict come before any charge
    if (this.hearing) { if (!this.stepHearing(dt)) return; }
    // a hub's dark gate asks the Warden key for its reason before the charge (content/board.ts): once, as she comes into the ring
    else if (this.uplinking && this.askBoard()) return;
    // a rock or a guard on the mast holds the charge; a tether hunter drags it
    const blk = this.uplinkBlock;
    // (a loud relay charges at half rate while she drifts quiet, World.quiet)
    // (a chorus relay charges faster for every relay she woke on the way, World.chorus)
    // (a convinced Sentinel opens in TRUST_T whatever sits on it; a forced override takes FORCE_T of her own holding)
    const trusting = this.hearing && this.trusted;
    const pace = !this.hearing ? 1 : trusting ? UPLINK_TIME / TRUST_T : UPLINK_TIME / FORCE_T;
    const rate = trusting ? 1 : (!blk ? 1 : blk === 'Drive the hunter off the Sentinel' ? HUNTED_RATE : 0) * (this.quiet ? LOUD_QUIET_RATE : 1) * this.chorus;
    const r = stepUplink(this.w.uplink, this.uplinking, rate * pace, dt);
    if (b.def.twist === 'loud' && r.charge > this.w.uplink && !this.quiet) this.stepNoise(dt);
    // a hungry relay's core drinks the jump fluid as it charges (content/road.ts LEG_RELAYS)
    if (b.def.twist === 'hungry' && r.charge > this.w.uplink) this.w.cyrite = Math.max(0, this.w.cyrite - (r.charge - this.w.uplink) * HUNGRY_FEED);
    this.w.uplink = r.charge;
    if (!r.stage) return;
    // woken, the relay overrides the lock: what Custody sent for it breaks off (a hunter would otherwise circle the gate's field for ever)
    if (r.stage === 3) for (const a of this.w.aliens) if (this.waveHulls.has(a.id)) { a.fleeing = true; a.mode = 'leave'; }
    const reach = !!(b.def.script && REACH_RELAYS[b.def.script]);
    const loud = b.def.twist === 'loud', last = b.def.twist === 'threshold';
    // (a hearing's one wave comes on its own clock, stepHearing; a staged wake sends one at each of its first two stages)
    const sized = this.hearing ? [] : this.sized(uplinkWave(r.stage, this.tier));
    const hunted = sized.some((w) => w.hunter);
    // the first system has no stop script: the woken relay is told here, and Sam follows it
    if (r.stage === 3 && b.def.first) {
      this.w.flags.add(relayKey(b.def));
      // (its own notice says the gate is open: the gate's "open · fly through" would say it twice)
      this.w.holdNoted = 'open';
      this.w.events.push({ type: 'storyNotice', tone: 'teal', headline: 'Ada’s key works', reason: 'Jump Gate open', main: true });
      // (queued before the hauler's line: Sam's word follows the key)
      this.w.radioLines('sam_relay', tr('Sam Okoro'), 'miners', [tr(SAM_RELAY)], 5);
      // the Sentinel, awake, tells her its promise: once in the whole game (docs/LORE.md)
      if (!this.w.flags.has('covenant_heard')) this.w.follow('sentinel_covenant', 12);
    }
    // the moment she connects, ADA-1 hears an old report: Varo's warning (the Wall has it at once), then the ships the uplink drew
    // (owner's copy and order, 28 November 2026)
    // ...but the ships first, over whatever is on the radio, as they come (owner, 11 December 2026: she warned of the attack once it had begun)
    if (r.stage === 1 && b.def.first) {
      this.w.flags.add('clue_reserves');
      this.w.radioLines('now_core_ships', tr(ADA), 'core', [tr(CORE_SHIPS)], 0);
      this.w.radioLines('core_first', tr(ADA), 'core', [tr(CORE_FIRST)], 6);
    }
    // past the first system the gate's Sentinel speaks for itself: the key overrides its lock, and then it lifts its rule
    // (the Threshold's is the First Sentinel: it has a question of its own, asked over the fight for its mast)
    if (!this.hearing && !b.def.first && (b.def.hub || !reach) && r.stage === 1) this.w.radioLines(last ? 'cue_first_sentinel' : 'sentinel_override', tr(last ? FIRST_SENTINEL : this.from), 'sentinel', [tr(last ? FIRST_ASKS : SENTINEL_OVERRIDE)], 1);
    // (a convinced Sentinel opens the gate in its own words; a forced one says it has lost the gate)
    // (a Sentinel that heard her out has said so in its verdict: its stage-one words would come after it, out of order; owner, 11 December 2026)
    // (what it saw the night the gates locked is in that verdict: content/sentinels.ts VERDICT)
    if (!b.def.first && r.stage === 3 && !(this.hearing && !this.forced)) this.w.radioLines(last ? 'cue_first_opens' : 'sentinel_open', tr(last ? FIRST_SENTINEL : this.from), 'sentinel', [last ? this.rolled : tr(this.hearing && this.forced ? SENTINEL_LOCKOUT : SENTINEL_OPEN)], 1);
    // the network passes word down the line: the next Sentinel has heard her name from the last (once it has one to pass)
    // (a Sentinel that hears her out says it as it wakes, before its verdict: stepHearing)
    if (!b.def.first && r.stage === 1 && !this.hearing) this.passWord(4);
    // (elsewhere the last stage is told by the stop's own row: "Ada’s key works", content/script/arrivals.ts)
    // a split relay: this mast is awake, the next is marked (the core wakes on the third)
    // (a convinced Sentinel opens all three masts at once: she never flies between them)
    const split = b.def.twist === 'split' && !trusting;
    if (split) {
      b.split = r.stage;
      if (r.stage < 3) { const m = SPLIT_MASTS[r.stage]!; b.drift = this.backFrom(m.back, m.across); }
    }
    if (r.stage < 3 && split) this.w.events.push({ type: 'storyNotice', tone: 'amber', headline: 'One part awake', reason: hunted ? 'a hunter ship is coming' : 'fly to the next' });
    // (one notice for the wake, as it begins: the uplink bar shows the stages, and a hunter says so itself; owner 5 December 2026: too many notices)
    else if (r.stage === 1 && !this.hearing) this.w.events.push({ type: 'storyNotice', tone: 'amber', headline: 'Reactivating the Sentinel', reason: loud ? 'the Thren can hear it singing' : last ? 'the last gate is waking up' : 'Custody has noticed', main: true });
    else if (r.stage < 3 && hunted) this.w.events.push({ type: 'storyNotice', tone: 'amber', headline: 'Nearly there', reason: 'a hunter ship is coming' });
    this.spawn(sized);
    // the locals she helped come out at the first wave (content/waves.ts COVER)
    if (r.stage === 1 && !this.hearing) this.callCover();
  }

  /** The wave tier of this relay (content/waves.ts): bigger down the road. */
  private get tier(): ReturnType<typeof waveTier> {
    const b = this.w.bk!;
    const gate = b.def.first ? -1 : Math.max(0, GATES.findIndex((g) => g.script === b.def.script) - 1);
    return waveTier(!!b.def.first, !!(b.def.script && REACH_RELAYS[b.def.script]), gate);
  }

  /** A wave cut to fit: topped up to WAVE_CROWD hostile hulls on her, hunters first (a hot system sends fewer). Nothing human comes to a loud relay or the Threshold. */
  private sized(wave: ReturnType<typeof uplinkWave>): ReturnType<typeof uplinkWave> {
    // (nothing human lives in the Hollows: at a loud relay the Thren its noise draws are the whole fight, World.stepNoise)
    // (and at the Threshold, Calloway's own guns are the fight: content/script/threshold.ts)
    const tw = this.w.bk?.def.twist;
    if (tw === 'loud' || tw === 'threshold') return [];
    let room = Math.max(0, WAVE_CROWD - this.w.aliens.filter((a) => !a.ward && !a.fleeing && this.w.committed(a)).length);
    return [...wave].sort((p, q) => Number(!!q.hunter) - Number(!!p.hunter)).map((w) => { const n = Math.min(w.n, room); room -= n; return { ...w, n }; }).filter((w) => w.n > 0);
  }

  /** Sends a sized wave in from ahead: its hulls break off once the relay is awake, and a hunter makes for the mast. */
  private spawn(sized: ReturnType<typeof uplinkWave>): void {
    const hunted = sized.some((w) => w.hunter);
    const rows = (h: boolean) => sized.filter((w) => !!w.hunter === h).map((w) => ({ variant: w.variant, n: w.n, from: 'ahead' as const }));
    if (rows(false).length) for (const id of this.w.applyOutcome({ text: '', spawn: rows(false) }, 0, [])) this.waveHulls.add(id);
    if (hunted) for (const id of this.w.applyOutcome({ text: '', spawn: rows(true) }, 0, [])) { this.hunters.add(id); this.waveHulls.add(id); }
  }

  /** The locals she helped come out to fly cover, once a wake (content/waves.ts COVER; at the Threshold everyone who came). */
  private callCover(): void {
    const b = this.w.bk!;
    const last = b.def.twist === 'threshold';
    if (this.cover) return;
    // (at the Threshold, everyone who came: their guns fire the faster for each)
    this.allies = last ? ALLIES.filter((f) => this.w.flags.has(f)).length : 1;
    const c = last ? (this.allies ? THRESHOLD_COVER.find((x) => (!x.flag || this.w.flags.has(x.flag)) && !(x.not && this.w.flags.has(x.not))) : undefined) : COVER.find((x) => x.stop === b.def.script && this.w.flags.has(x.flag));
    if (c) {
      this.cover = c;
      // (whoever spoke for themselves on the way in is not named again: content/script/threshold.ts)
      const spoke = (f: string) => { const row = GATHERING.find((g) => g.flag === f)?.row; return !!row && this.w.floor.log.some((l) => l.id === `story_${row}`); };
      const named = last ? ALLIES.filter((f) => this.w.flags.has(f) && !spoke(f)).map((f) => tr(ALLY_LINES[f]!)) : [];
      this.w.radioLines(`cover_${c.stop}`, tr(c.from), c.caller, [tr(c.line), ...named], 2);
    }
  }

  // ── the hearing: connect, convince, unlock (sim/uplink.ts) ──────────────
  /** How far the link is up (0 to 1), whether its question has been put this sortie, seconds since it called Custody (-1: not), and whether the wave has come. */
  private link = 0;
  private asked = false;
  private forceT = -1;
  private waitT = 0;
  /** The wait before this sortie's first question is over (heldBack). */
  private waited = false;
  private forceWave = false;

  /** This Sentinel is talked round, not charged: every one past the first system, but the Threshold's and one its locals wake. */
  get hearing(): boolean {
    const b = this.w.bk;
    return !!b && !b.def.first && b.def.script !== 'narrows' && b.def.twist !== 'threshold' && !this.given;
  }
  private get key(): string { return relayKey(this.w.bk!.def); }
  /** This Sentinel's name and who that is, now it is awake (content/sentinels.ts): the lockdown had taken it off it. */
  private get script(): string | undefined { const d = this.w.bk?.def; return d?.first ? 'first' : d?.script; }
  private get name(): string { return sentinelName(this.script); }
  private get from(): string { return sentinelFrom(this.script); }
  /** The First Sentinel, awake: it calls the roll of every one she woke. */
  private get rolled(): string {
    const names = rollCall(awakeSentinels(this.w.flags));
    return names ? tr(FIRST_OPENS, { names }) : tr(FIRST_OPENS_ALONE);
  }
  /** It believed her and is opening the gate itself. */
  get trusted(): boolean { return this.w.flags.has(`${this.key}_trusted`); }
  /** It refused and called Custody: she forces the override by hand. */
  get forced(): boolean { return this.w.flags.has(`${this.key}_forced`); }

  /** Where the hearing stands ('' when this relay has none, or it is awake). */
  get phase(): '' | 'connect' | 'ask' | 'trust' | 'force' {
    if (!this.hearing || !this.wakeRelay) return '';
    return this.trusted ? 'trust' : this.forced ? 'force' : this.link < 1 ? 'connect' : 'ask';
  }
  /** What the HUD's bar shows: the link as it comes up, then the gate opening (or the override). */
  get shown(): number {
    const p = this.phase;
    return p === 'connect' ? this.link : p === 'ask' ? 1 : this.w.uplink;
  }
  /** The records this Sentinel weighs (sim/hearing.ts): its region's and before, and a hub Board's blanks. */
  records(): { found: number; of: number } {
    const b = this.w.bk!, stop = b.def.hub?.stop;
    return sentinelRecords(this.w.flags, b.def.region ?? 0, (stop && BOARDS.find((x) => x.stop === stop)?.cards) || []);
  }

  /** The network's word down the line: the Sentinel has heard her name from the last one (once there is one to pass). */
  private passWord(delay: number): void {
    const script = this.w.bk?.def.script;
    if (!script) return;
    const passed = passedWord(script, this.w.flags);
    if (!passed) return;
    const word = WORD[script]?.[passed] ?? (passed === 'forced' ? WORD_FORCED : WORD_TRUSTED);
    this.w.radioLines('sentinel_word', tr(this.from), 'sentinel', [tr(word, { name: tr(sentinelName(lastReached(script, this.w.flags) ?? '')) })], delay);
  }

  /**
   * The Sentinel is awake and its first question is next: it waits for the story's lines still queued (its own word down the line), at
   * most HEAR_WAIT s, and only for the line on screen. The gate's earlier talk still queued (the convoy waved through, ADA-1 on it, a resident) is past and goes unsaid: it kept
   * the question 20 s behind it while the HUD read "listening 100%" (owner, 12 December 2026: "stuck on this screen").
   */
  private heldBack(dt: number): boolean {
    this.waitT += dt;
    this.w.dropRadio((id) => /^(cue_gate_pass|scene_gov_pass|resident_)/.test(id));
    // a job's call still ringing is put back and rings again after the questions: neither waits out the other's countdown
    if (this.w.call) this.w.holdCall();
    // (it no longer waits for queued lines: they follow its question, owner 14 December 2026, radio is never a blocker)
    return this.waitT < HEAR_WAIT && this.w.floor.speaking(this.w.runTime);
  }

  /** The hearing's step: true once the charge may run (it is opening the gate, or she is forcing it). */
  private stepHearing(dt: number): boolean {
    const key = this.key;
    if (this.trusted) return true;
    if (this.forced) {
      // the Custody call: one defined wave, FORCE_WAVE_AT into the override (a reload starts the clock again)
      // (the clock starts as she first holds in the ring, after the arrival's hush)
      if (this.forceT < 0) this.forceT = 0;
      if (this.w.phase === 'play' && (this.uplinking || this.forceT > 0)) this.forceT += dt;
      if (!this.forceWave && this.forceT >= FORCE_WAVE_AT) {
        this.forceWave = true;
        const sized = this.sized([...uplinkWave(1, this.tier), ...uplinkWave(2, this.tier)]);
        if (sized.length) this.w.events.push({ type: 'storyNotice', tone: 'red', headline: 'Custody’s here', reason: 'stay close and hold on', main: true });
        this.spawn(sized);
        this.callCover();
      }
      return true;
    }
    // 1. the link: she holds close with the key, and the government's restrictions come off it
    if (this.link < 1) {
      if (this.uplinking && !this.uplinkBlock) {
        this.link = Math.min(1, this.link + dt / CONNECT_T);
        if (this.link >= 1) {
          // (a hub's Sentinel puts its first question at once, and one that has the last hub's word is convinced already: the notice came up
          // after the answers, still saying "convince it"; 25 December 2026)
          if (!BOARDS.some((x) => x.stop === this.w.bk!.def.hub?.stop) && !this.w.flags.has(HUB_TRUSTED)) this.w.events.push({ type: 'storyNotice', tone: 'teal', headline: tr('{name} is awake', { name: this.name }), reason: 'still believes the lie · prove it', main: true });
          this.passWord(1);
        }
      }
      return false;
    }
    // 2. it wants answers. A hub's Sentinel questions her: three things the story has told her (content/board.ts)
    if (this.w.phase !== 'play') return false;
    const b = this.w.bk!;
    const board = b.def.hub?.stop ? BOARDS.find((x) => x.stop === b.def.hub!.stop) : undefined;
    let believed: boolean;
    let vouched = false, flagged = false;
    if (board) {
      // (it waits for the story's lines in flight, at most HEAR_WAIT s: its first question never cuts a voice off)
      if (!this.waited && this.heldBack(dt)) return false;
      this.waited = true;
      if (this.askBoard()) return false;
      // (the override, taken at any question, ends the questions: no answer can make up for it)
      const gaveUp = boardForced(board, this.w.flags);
      if (!gaveUp && board.cards.some((c) => !this.w.flags.has(boardFlag(c, true)) && !this.w.flags.has(boardFlag(c, false)))) return false;
      if (!gaveUp && this.askAgain(board)) return false;
      believed = !gaveUp && boardScore(board, this.w.flags) >= BOARD_TRUST;
    } else if (this.w.flags.has(HUB_TRUSTED)) {
      // a region's gate system: its Sentinel has the last hub Sentinel's record of her, and goes by it
      believed = true;
      vouched = true;
    } else {
      // (a hub Sentinel that refused her flags her, but one failed exchange never condemns her: this one still hears her out,
      // owner's notes, 7 December 2026)
      flagged = this.w.flags.has(HUB_FORCED);
      // anywhere else (a Sentinel with no questions of its own): she shows it the records she holds, or forces it
      const showed = this.w.flags.has(`${key}_show`), force = this.w.flags.has(`${key}_force`);
      if (!showed && !force) {
        if (!this.asked) {
          if (this.heldBack(dt)) return false;
          this.asked = true; this.w.openComms(this.hearingCard());
        }
        return false;
      }
      believed = showed && believes(this.records());
    }
    // 3. its verdict: does her account fit what it holds? (a hub's verdict travels on to the gate system's Sentinel after it)
    // (its first words, still waiting behind a card, are past now: the verdict would come before them)
    this.w.dropRadio((id) => id === 'sentinel_word' || id === 'sentinel_override');
    if (believed) {
      this.w.flags.add(`${key}_trusted`);
      if (board) { this.w.flags.add(HUB_TRUSTED); this.w.flags.delete(HUB_FORCED); }
      this.w.radioLines('now_sentinel_trust', tr(this.from), 'sentinel', [tr(VERDICT[b.def.script ?? ''] ?? (vouched ? SENTINEL_VOUCHED : SENTINEL_TRUST))], 0.5);
      this.w.events.push({ type: 'storyNotice', tone: 'teal', headline: tr('{name} believes you', { name: this.name }), reason: 'the gate is opening', main: true });
    } else {
      this.w.flags.add(`${key}_forced`);
      if (board) { this.w.flags.add(HUB_FORCED); this.w.flags.delete(HUB_TRUSTED); }
      this.forceT = 0;
      b.heat = Math.min(1, b.heat + FORCED_HEAT);
      this.w.radioLines('now_sentinel_doubt', tr(this.from), 'sentinel', [tr(vouched || flagged ? SENTINEL_WARNED : SENTINEL_DOUBT)], 0.5);
      this.w.events.push({ type: 'storyNotice', tone: 'amber', headline: tr('{name} called Custody', { name: this.name }), reason: 'force the gate yourself', main: true });
    }
    return false;
  }

  /** The Sentinel's question, with her answer and the records she can show it. */
  private hearingCard(): CardDef {
    const key = this.key, r = this.records(), ok = believes(r);
    return {
      id: 'sentinel_hear', kind: 'warning', caller: 'sentinel', trigger: 'story', glass: 'cyan', status: 'Hearing', quote: true,
      from: this.from, title: tr('{name} wants the truth', { name: this.name }),
      text: `${SENTINEL_ASK}\n${JUNO_ACCOUNT}`,
      cargo: 'The Wayward · Ada’s key in the Sentinel',
      choices: [
        {
          id: 'show', label: 'Show it the file', tone: 'help', tag: ok ? 'Convincing' : 'Thin',
          hint: tr('{found} of {of} pieces of proof found so far', { found: String(r.found), of: String(r.of) }),
          win: { text: 'The Sentinel reads what you’ve got', flag: [`${key}_show`] },
        },
        {
          id: 'force', label: 'Force the gate', tone: 'fight', tag: 'Combat',
          hint: 'It calls Custody · a long hold under fire',
          win: { text: 'You stop talking and force it', flag: [`${key}_force`] },
        },
      ],
    };
  }

  /** Tether hunters (content/waves.ts): hulls that make for the mast and hold the charge while they sit by it. */
  private hunters = new Set<number>();
  /** Every hull a relay's waves sent, so they break off once it is awake. */
  private waveHulls = new Set<number>();
  /** Whether this wake's damping pulse has gone, and the locals flying cover (null: none), and their next shot. */
  private pulsed = false;
  private cover: CoverRow | null = null;
  private coverT = 0;
  /** How many guns fly the cover (the allies who came, at the Threshold; 1 elsewhere). */
  private allies = 1;

  /** Hostile hulls near the mast that hold the charge: a guard on a guarded relay, or a tether hunter. */
  private onMast(rl: { x: number; z: number }): Alien[] {
    const guarded = this.w.bk?.def.twist === 'guarded';
    return this.w.aliens.filter((a) => !a.ward && !a.fleeing && (guarded || this.hunters.has(a.id)) && dhypot(a.x - rl.x, a.z - rl.z) < GUARD_HOLD);
  }

  /** A hunter closes on the mast on top of its own flying, and settles there. */
  private stepHunters(rl: { x: number; z: number }, dt: number): void {
    if (!this.hunters.size) return;
    for (const id of this.hunters) {
      const al = this.w.aliens.find((a) => a.id === id);
      if (!al) { this.hunters.delete(id); continue; }
      if (al.fleeing || al.snare > 0) continue;
      const dx = rl.x - al.x, dz = rl.z - al.z, d = dhypot(dx, dz);
      if (d <= HUNT_SIT) continue;
      const v = Math.min(d - HUNT_SIT, HUNT_PULL * dt);
      al.x += (dx / d) * v; al.z += (dz / d) * v;
    }
  }

  /**
   * The relay's damping pulse: once a wake, once its lamps are lit, it throws the hulls crowding its ring outward and snares them a
   * moment. It goes by itself when a guard or a hunter sits on the mast, or when the ring is crowded while she holds the key.
   */
  private stepPulse(rl: { x: number; z: number }): void {
    if (this.pulsed || this.w.uplink < 1 / 3 - 1e-9) return;
    const near = this.w.aliens.filter((a) => !a.ward && !a.fleeing && this.w.committed(a) && dhypot(a.x - rl.x, a.z - rl.z) < PULSE_R);
    if (!this.onMast(rl).length && !(this.uplinking && near.length >= PULSE_CROWD)) return;
    this.pulsed = true;
    for (const a of near) {
      const dx = a.x - rl.x, dz = a.z - rl.z, d = dhypot(dx, dz) || 1;
      a.vx = (dx / d) * PULSE_PUSH; a.vz = (dz / d) * PULSE_PUSH;
      // (thrown past the mast's hold, so the charge runs again while they come back)
      const out = Math.max(d, GUARD_HOLD + 20);
      a.x = rl.x + (dx / d) * out; a.z = rl.z + (dz / d) * out;
      a.snare = Math.max(a.snare, PULSE_SNARE);
    }
    this.w.events.push({ type: 'relayPulse', x: rl.x, z: rl.z, r: PULSE_R });
  }

  /** The locals' guns: a shot at the nearest hostile hull near the mast every few seconds, for the rest of the wake. */
  private stepCover(rl: { x: number; z: number }, dt: number): void {
    if (!this.cover || (this.coverT -= dt) > 0) return;
    this.coverT = COVER_EVERY / Math.max(1, this.allies);
    let best: Alien | null = null, bd = COVER_R;
    for (const a of this.w.aliens) {
      if (a.ward || a.fleeing || !this.w.committed(a)) continue;
      const d = dhypot(a.x - rl.x, a.z - rl.z);
      if (d < bd) { bd = d; best = a; }
    }
    if (!best) return;
    this.w.events.push({ type: 'flak', x: best.x, y: best.y, z: best.z });
    this.w.hurtAlien(best, COVER_DMG, 'hazard', best.x, best.y, best.z);
  }

  /** A buried relay's rock, while it sits on the mast (sim/uplink.ts); whether a guarded relay's picket has been sent. */
  private burial: Bulwark | null = null;
  private buried = false;
  private guardsSent = false;
  private adriftTold = false;
  private jamTold = false;
  private hungryTold = false;
  private twistTold = false;
  /** A loud relay's noise (0 to 1, a knot comes when it fills) and the knots it has drawn this wake. */
  private noise = 0;
  private knots = 0;
  private jamT = 0;

  /** She is at a loud relay, in its ring and drifting slow enough that the charge runs quiet (content/road.ts LEG_RELAYS). */
  get quiet(): boolean {
    return this.w.bk?.def.twist === 'loud' && this.uplinking && dhypot(this.w.ship.vx, this.w.ship.vz) < topSpeed(this.w.hull) * LOUD_STILL;
  }

  /** A chorus relay's rate (content/road.ts LEG_RELAYS): every relay she woke answers it (1 anywhere else). */
  get chorus(): number {
    return this.w.bk?.def.twist === 'chorus' ? chorusRate(wardenRelays(this.w.flags)) : 1;
  }

  /** What the HUD says while the charge runs (English, for t()): a loud relay tells her whether she is being heard; a chorus that the others answer. */
  get uplinkLine(): string {
    const p = this.phase;
    if (p === 'connect') return CONNECT_STEPS[Math.min(CONNECT_STEPS.length - 1, Math.floor(this.link * CONNECT_STEPS.length))]!;
    if (p === 'ask') return tr('{name} is listening', { name: this.name });
    if (p === 'trust') return tr('{name} is opening the gate', { name: this.name });
    // (a loud or chorus relay keeps its own line through a forced override: nothing human comes to the Hollows)
    const own = this.w.bk?.def.twist === 'loud' || (this.w.bk?.def.twist === 'chorus' && this.chorus > 1);
    if (p === 'force' && !own) return this.forceWave ? 'Custody’s on you · stay close' : 'Forcing the gate · stay close';
    if (this.w.bk?.def.twist === 'chorus' && this.chorus > 1) return 'Waking up · the others are helping';
    if (this.w.bk?.def.twist !== 'loud') return 'Reactivating the Sentinel';
    return this.quiet ? 'Waking it quietly' : 'Too loud · the Thren can hear';
  }

  /** Loud charging fills the noise; when it fills, a Thren knot comes for the mast (a few a wake), and it breaks off when the relay wakes. */
  private stepNoise(dt: number): void {
    if (this.knots >= LOUD_MAX || (this.noise += dt / LOUD_FILL) < 1) return;
    this.noise = 0; this.knots++;
    for (const id of this.w.applyOutcome({ text: '', spawn: [{ variant: 'mote', n: LOUD_KNOT, from: 'around' }] }, 0, [])) this.waveHulls.add(id);
    this.w.events.push({ type: 'storyNotice', tone: 'red', headline: 'Thren coming', reason: 'they heard the Sentinel singing', main: true });
  }

  /** A jammed relay's static is bursting now (content/road.ts LEG_RELAYS): on a fixed cycle from the arrival. */
  get jammed(): boolean {
    return this.w.bk?.def.twist === 'jammed' && this.w.runTime % JAM_CYCLE >= JAM_QUIET;
  }

  /** An offset from where the relay stands, back toward where she came in and across (sim/breakout.ts laneBack). */
  private backFrom(back: number, across: number): { x: number; z: number } { return laneBack(this.w.bk!.lane, back, across); }

  /** A relay's twist (content/road.ts REACH_RELAYS): the rock on a buried mast, held where it sits; the picket on a guarded one, when she comes near. */
  private stepTwist(rl: { x: number; z: number }, dt: number): void {
    const tw = this.w.bk?.def.twist;
    if (tw === 'buried') {
      if (!this.buried) { this.buried = true; this.burial = this.w.field.bury(rl.x, rl.z, BURIED_R, BURIED_HP); }
      // (the rock is pinned: the field never wraps it round the ship, sim/field.ts)
      if (this.burial && !this.w.field.bulwarks.includes(this.burial)) {
        this.burial = null;
        this.w.events.push({ type: 'storyNotice', tone: 'teal', headline: 'Sentinel clear', reason: 'hold in its ring', main: true });
      }
    }
    if (tw === 'adrift') {
      // the mast tumbles on a slow loop out from where it stood: she keeps in its ring as it goes (it steadies once awake)
      const a = (this.w.runTime / ADRIFT_LOOP) * Math.PI * 2;
      this.w.bk!.drift = this.backFrom(ADRIFT_OUT + ADRIFT_A * dsin(a), ADRIFT_B * dsin(2 * a));
      if (!this.adriftTold && dhypot(this.w.ship.x - rl.x, this.w.ship.z - rl.z) < ADRIFT_TELL) {
        this.adriftTold = true;
        this.w.events.push({ type: 'storyNotice', tone: 'amber', headline: 'Sentinel adrift', reason: 'keep in its ring as it tumbles', main: true });
      }
    }
    if (tw === 'jammed' && this.jammed) {
      // a burst of static: lightning on the mast while it lasts (the charge waits it out, World.uplinkBlock)
      if ((this.jamT -= dt) <= 0) {
        this.jamT = JAM_STRIKE;
        // a crackle down the mast, top to foot, jagged
        const pts: number[] = [];
        for (let k = 0; k <= 6; k++) pts.push(rl.x + this.w.rng.range(-2.5, 2.5), 40 - k * 7, rl.z + this.w.rng.range(-2.5, 2.5));
        this.w.events.push({ type: 'arc', points: pts });
      }
      if (!this.jamTold && dhypot(this.w.ship.x - rl.x, this.w.ship.z - rl.z) < ADRIFT_TELL) {
        this.jamTold = true;
        this.w.events.push({ type: 'storyNotice', tone: 'amber', headline: 'Sentinel jammed', reason: 'the static comes and goes', main: true });
      }
    }
    if (tw === 'hungry' && !this.hungryTold && dhypot(this.w.ship.x - rl.x, this.w.ship.z - rl.z) < UPLINK_R) {
      this.hungryTold = true;
      this.w.events.push({ type: 'storyNotice', tone: 'amber', headline: 'Sentinel hungry', reason: 'it drinks your Cyrite', main: true });
    }
    if (tw === 'chorus' && !this.twistTold && this.chorus > 1 && dhypot(this.w.ship.x - rl.x, this.w.ship.z - rl.z) < UPLINK_R) {
      this.twistTold = true;
      this.w.events.push({ type: 'storyNotice', tone: 'teal', headline: 'They’re all answering', reason: 'every Sentinel you woke', main: true });
    }
    if (tw === 'loud' && !this.twistTold && dhypot(this.w.ship.x - rl.x, this.w.ship.z - rl.z) < UPLINK_R) {
      this.twistTold = true;
      this.w.events.push({ type: 'storyNotice', tone: 'amber', headline: 'Sentinel singing', reason: 'drift slowly to keep it quiet', main: true });
    }
    if (tw === 'guarded' && !this.guardsSent && dhypot(this.w.ship.x - rl.x, this.w.ship.z - rl.z) < GUARD_WAKE) {
      this.guardsSent = true;
      for (let i = 0; i < GUARDS; i++) {
        const a = (i / GUARDS) * Math.PI * 2;
        this.w.spawnHostile('picket', { x: rl.x + dcos(a) * 30, y: 0, z: rl.z + dsin(a) * 30 }, null, true);
      }
      this.w.events.push({ type: 'storyNotice', tone: 'red', headline: 'Sentinel guarded', reason: 'drive them off it', main: true });
    }
  }

  /** Why the uplink cannot run at a relay with a twist ('' when it can): the HUD's objective says what to do (English, for t()). */
  get uplinkBlock(): string {
    const rl = this.wakeRelay;
    if (!rl) return '';
    if (this.burial) return 'Break the rock off the Sentinel';
    if (this.jammed) return 'Wait for the static to pass';
    if (this.w.bk?.def.twist === 'refused' && !this.w.flags.has(`relay_ok_${this.w.bk.def.script}`)) return 'Hear the locals out first';
    if (this.w.bk?.def.twist === 'hungry' && this.w.cyrite <= 0.05) return STARVED;
    const sit = this.onMast(rl);
    if (sit.length) return this.w.bk?.def.twist === 'guarded' && !sit.some((a) => this.hunters.has(a.id)) ? 'Drive the guards off the Sentinel' : 'Drive the hunter off the Sentinel';
    return '';
  }

  /** The lane is open on this sortie (World.openLane). */
  laneOpened = false;

  /** A woken relay's lane: hulls come through the gate (sim/traffic.ts), and one of them says so on the radio a little after the key, if the radio has room. */
  private openLane(voice: boolean): void {
    this.laneOpened = true;
    // what was said of a shut gate is out of date once it opens: a Sentinel refusing her, a government pass, drones picking at a dead mast
    this.w.dropRadio((id) => /^(cue_gate_pass|scene_gov_pass|resident_|sentinel_override|sentinel_word)/.test(id));
    if (!this.w.traffic) this.w.traffic = new Traffic(this.w, { n: 0, patrols: false, routes: [], busy: false });
    this.w.traffic.openLane(this.w);
    if (!voice) return;
    const line = this.w.bk?.def.hub ? HUB_LANE_LINE : LANE_LINES[(GATES.findIndex((g) => g.script === this.w.bk?.def.script) + 1) % LANE_LINES.length]!;
    this.w.radioLines('lane_open', tr('Hauler captain'), 'frontier', [tr(line)], 15);
  }
}

/** A Sentinel's card with a line of its own before the question, in its voice. */
function said(card: CardDef, line: string): CardDef {
  // (one voice, one quote: its line runs straight into the question)
  return { ...card, text: card.text.startsWith('“') ? `“${line}\n${card.text.slice(1)}` : `“${line}”\n${card.text}` };
}
