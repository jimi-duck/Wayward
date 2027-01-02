import { SETTING_DEFS, settingOf } from '../content/skies';
import { ON_ROAD } from '../content/road';
import { hubBoard, type Board } from '../sim/hubboard';
import { guideTarget, fix, storyTarget, inFight } from '../sim/guide';
import { coursePlace, symOf } from '../sim/nav';
import { POST_COURSE } from '../sim/postings';
import { replay } from './replay';
import { CONTRACT_ID, ratio, type Cargo } from '../sim/contract';
import { clamp } from '../core/math';
import type { SystemKind } from '../content/systems';
import type { Sector } from '../render/sector';
import { ENCOUNTERS, type Encounter, type EncounterId } from '../sim/encounters';
import { alienLabel, cloaked } from '../sim/enemies';
import { IDENT_RANGE } from '../sim/guide';
import type { GameEvent } from '../sim/events';
import { DOCK_TIME, LOW_SUPPLIES } from '../sim/breakout';
import { RECOVERY_FLAG } from '../sim/recovery';
import type { PowerKind } from '../sim/events';
import { POWER_HINT, POWER_LABEL, STOCKED } from '../sim/pickups';
import { NAMED } from '../content/features';
import { REPORT_GOOD, REPORT_TEXT, type ReportKind } from '../sim/space';
import { cargoOf, lessonOf } from '../sim/tutor';
import { courseTitle } from '../sim/objective';
import { ABOARD, PATIENCE } from '../sim/standoff';
import type { World } from '../sim/world';
import { Radar } from './radar';
import { Heading } from './guide';
import { range, Targeting } from './targeting';
import { num, plural, t } from '../i18n';
import { heard } from './heard';
import { damageWord } from './panels';
import { Notifier, NoticePlates, type Notice } from './notify';
import { blockOf, cheapest, quickPicks } from '../sim/bay';
import { lockLifted, paintAt } from '../sim/postjump';
import { recovering } from '../sim/recovery';
import { HUB_REACH } from '../sim/expanse';

/** A name put into the objective list's HTML: shown as text, whatever it holds (written as the browser writes it back, so the list's compare holds). */
const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };
const esc = (s: string): string => s.replace(/[&<>]/g, (c) => ESC[c]!);
import { wantedPips } from '../sim/pressure';

// ── the HUD ───────────────────────────────────────────────────────────────
// The ship and the world come first; the HUD answers five questions and
// shows anything else only when it is the answer (docs/HUD.md).
//   what am I doing    · upper left: one objective, how far, and the one
//                        threat worth a line
//   where to           · upper centre: the heading tape, the objective on it;
//                        in the world, a name and a distance on the place
//   am I in danger     · the alert card bottom right (yellow: observed, red:
//                        targeted), the capital ship, the target in the brackets
//   is the ship fine   · upper right: hull, fuel, energy; munitions say more
//                        in a fight; stores in one quiet line
//   what is around me  · lower left: the scope, and the sector
// The lower right holds the last thing that happened and, when something can
// be fitted, [B] Open bay. Every figure is live. Text is written ten times a
// second, the scope thirty, the world every frame.

export const FACTION_NAME: Record<string, string> = { gutter: 'Gang', custody: 'Custody', office: 'Secret police', voice: 'Voice', thren: 'Thren' };
const faction = (f: string) => t(FACTION_NAME[f] ?? f);
const LOG_LINES = 1;
const LOG_LIFE = 4.5;
/** What the ship says is wrong with it, in a few words (World.warnings). */
/** How to do each lesson step, as the words for keys, a touch screen and a pad (the HUD shows the one that fits). */
const LESSON_HINT: Record<string, Array<[string, string]>> = {
  fire: [['h-keys', 'Hold Space to fire your lasers'], ['h-touch', 'Hold the fire control to shoot'], ['h-pad', 'Hold A to fire your lasers']],
  torpedo: [['h-keys', 'Press 2 to fire a torpedo'], ['h-touch', 'Tap the Torpedo button'], ['h-pad', 'Press X to fire a torpedo']],
  bay: [['h-keys', 'Press B to open the Bay'], ['h-touch', 'Tap Open Bay'], ['h-pad', 'Press Back to open the Bay']],
  dock: [['h-keys', 'Fly in slowly to dock'], ['h-touch', 'Fly in slowly to dock'], ['h-pad', 'Fly in slowly to dock']],
  fit: [['h-keys', 'Open the bay and pick the torpedo bay'], ['h-touch', 'Open the bay and pick the torpedo bay'], ['h-pad', 'Open the bay and pick the torpedo bay']],
  guns: [['h-keys', 'Hold Space for lasers · press 2 for a torpedo'], ['h-touch', 'Hold the fire control for lasers · tap Torpedo'], ['h-pad', 'Hold A for lasers · press X for a torpedo']],
  roll: [['h-keys', 'Press Shift to barrel roll'], ['h-touch', 'Tap Roll to barrel roll'], ['h-pad', 'Press B to barrel roll']],
  none: [],
};

const SHIP_WARN = {
  empty: 'Out of supplies · slower handling and weaker weapons',
  low: 'Supplies low',
  overloaded: 'Overloaded · slower to turn, run and fire',
} as const;

/** A hostile this close (units) earns the objective a threat line. */
const THREAT_NEAR = 320;
/** Seconds before the log says again that the self-repair has started. */
const MEND_QUIET = 10;
/** How long the Wanted callout stays. */
/** How long the Jump Gate stays marked once the tank can make the jump. */
const GATE_PING_S = 4;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
/** Set `hidden` only when it changes: hiding a hidden node is still a write the page has to process. */
const hide = (el: HTMLElement, v: boolean): void => { if (el.hidden !== v) el.hidden = v; };
const ROCK_BROKEN: Record<string, string> = { basalt: 'Rock broken', iron: 'Iron rock broken', rich: 'Rich rock broken', volatile: 'Volatile rock broken' };
const pad = (n: number, w: number) => String(Math.max(0, Math.round(n))).padStart(w, '0');
const fmt = num;

/** What the contract still asks, where (opening chapter, sheets A and C), or the loss once the raiders have the hold (E). */
function cargoLine(c: Cargo): string {
  if (c.onboard <= 0) return `${t('Cargo lost')} · ${t('{n} Cyrite', { n: ratio(c.onboard, c.quota) })}`;
  return `${t('{n} Cyrite remaining', { n: Math.max(0, c.quota - c.onboard).toLocaleString('en') })} · ${t('Cerro')}`;
}

/** A lesson's line for the device in hand (keys, touch or a pad), in English: the caller translates it. */
function deviceHint(id: string): string {
  const cls = document.documentElement.classList;
  const want = cls.contains('touch-ui') ? 'h-touch' : cls.contains('pad-ui') ? 'h-pad' : 'h-keys';
  return LESSON_HINT[id]?.find(([c]) => c === want)?.[1] ?? '';
}

/** Set a node's text only when it changed. */
function text(el: HTMLElement, t: string): void {
  if (el.textContent !== t) el.textContent = t;
}
/** A tick meter's fill, rounded to whole ticks. */
function ticks(el: HTMLElement, v: number, n: number, round: 'floor' | 'ceil' = 'floor'): void {
  const q = String(Math[round](clamp(v, 0, 1) * n) / n);
  if (el.style.getPropertyValue('--v') !== q) el.style.setProperty('--v', q);
}
/** Rebuild a row of blocks when the count changes. */
function blocks(host: HTMLElement, n: number): HTMLElement[] {
  if (host.children.length !== n) host.replaceChildren(...Array.from({ length: n }, () => document.createElement('i')));
  return [...host.children] as HTMLElement[];
}

interface LogLine { el: HTMLParagraphElement; text: string; at: number; kind: string; n: number; pts: number; }

/** She has broken her contract: anywhere past Cerro, or at home once the breach (or Sam's code) has come. */
function outlaw(world: World): boolean {
  return !world.bk?.def.home || world.flags.has(RECOVERY_FLAG) || world.flags.has('ship_stolen');
}

/** What the top-left label calls the sector while an event is on. */
/** The system's kind, and the kind of place it is (content/skies.ts): "Mining · Twin suns". Netted space says so instead. */
function placeLine(d: { kind: SystemKind; name?: string; system?: string; home?: boolean; netted?: boolean }): string {
  if (d.netted) return t('Custody control');
  const set = settingOf(d);
  return set ? `${t(KIND_NAME[d.kind])} · ${t(SETTING_DEFS[set].line)}` : t(KIND_NAME[d.kind]);
}

const KIND_NAME: Record<SystemKind, string> = {
  home: 'Kellern yards', mining: 'Mining system', port: 'Port system', transit: 'Open space', contested: 'Contested', gate: 'Gate', edge: 'The last gate',
};

const SECTOR_NAME: Record<EncounterId, string> = {
  rich_field: 'Mineral-rich field', distress: 'Distress call', convoy: 'Convoy route', ion_storm: 'Ion storm', nebula: 'Nebula',
  derelict: 'Derelict hulk', anomaly: 'Gravity well', skirmish: 'Skirmish', scene: 'Situation',
};

/** Seconds as m:ss. */
const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.max(0, Math.round(sec)) % 60).padStart(2, '0')}`;

/** Seconds a jump arrival's title card stays up, fade in and out included. */
const TITLE_SECS = 4.5;
/** A hub's cold open holds the title card this much longer, for the region's question. */
const COLD_OPEN_SECS = 2.5;

/** The pay under a finished job's headline: "+34 Cyrite · +3 supplies", or the job's name when it paid nothing. */
function payLine(cyrite: number, supplies: number, name: string, partial = false, quick = false): string {
  const pay = [...(cyrite > 0 ? [t('+{n} Cyrite', { n: num(cyrite) })] : []), ...(supplies > 0 ? [t('+{n} supplies', { n: supplies })] : [])];
  if (!pay.length) return name;
  return [...pay, ...(partial ? [t('part pay')] : []), ...(quick ? [t('quick bonus')] : [])].join(' · ');
}

export class Hud {
  private readonly radar = new Radar($<HTMLCanvasElement>('radar'));
  private readonly aim = new Targeting();
  private readonly guide = new Heading();
  private readonly log: LogLine[] = [];
  private textClock = 1;
  private measureClock = 0;
  private radarClock = 1;
  private bannerT = 0;
  /** The quiet centre message; what it cannot show goes to the corner log. */
  private readonly notifier = new Notifier(new NoticePlates(() => $('notice')), (l) => this.cornerLine(l));
  private world: World | null = null;
  private gain = 0;
  private gainT = 0;
  private plateKey = '';
  private sysKey = '';
  private powerKey = '';
  private readonly powerFull = new Map<string, number>();
  private seed = -1;
  private modeLvl = '';
  private modeKey = '';
  /** The Arcade's first runs: the sighted capital ship's card shows its two outcomes as chips (main.ts sets it). */
  capitalHelp = false;
  private condKey = '';
  /** The arcade's refit bay: the cheapest module in reach, and when it was last worked out. */
  private next = 0;
  private stockAt = 0;
  /** Modules that can be fitted now, and how many the badge last showed (it pulses when there are more). */
  private count = 0;
  private shown = 0;
  /** Opens the refit bay (main.ts), for the badge. */
  onBay: () => void = () => {};
  /** When the log last said the self-repair had started, so a flicker of danger does not repeat it. */
  private mendNoted = -Infinity;
  private centreKey = '';
  /** The run that ended in a jump: the next run's first frame shows the new system's title card. Seconds the card has left. */
  private jumpedRun: unknown = null;
  /** A jump's arrival is under way: the new system's title card is due or up (main.ts says nothing of the system itself then). */
  get arriving(): boolean { return this.jumpedRun !== null || this.titleT > 0; }
  private titleT = 0;
  /** The arrival line the title card's kicker shows. */
  private kicker: object | null = null;

  constructor() {
    // the refit bay's badge opens it, by tap or click; the flight controls behind never see the touch
    const upg = $('upg');
    upg.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); this.onBay(); });
    // on a phone the scope hangs under the objective, whose height follows what the run shows
    const objective = $('objective');
    new ResizeObserver(() => document.documentElement.style.setProperty('--sector-b', `${Math.round(objective.getBoundingClientRect().bottom)}px`)).observe(objective);
  }

  /** Size the scope's backing store. The HUD needs no lift: it leaves the picture alone. */
  layout(): number {
    this.radar.layout();
    this.measure();
    return 0;
  }

  /** The language changed: redraw what is only written when it changes. */
  relabel(): void {
    this.modeLvl = this.modeKey = this.condKey = this.powerKey = this.plateKey = '';
    this.seed = -1;
  }

  /** The bay would not open: say why, short, and shake the badge. */
  bayDenied(world: World, why: 'yellow' | 'red' | 'busy' | 'away'): void {
    if (why === 'busy') return;
    if (why === 'away') { this.note(world, t('To install upgrades, dock at a work bay'), 'hit'); return; }
    this.note(world, t(why === 'red' ? 'Bay unavailable during combat' : 'Bay unavailable during alert'), 'hit');
    this.retrigger($('upg'), 'deny');
  }

  /** Put a line on the log. Kills of the same kind in a quick run add up on one line. */
  /** A hint line under the objective (docs/DESIGN-GUIDELINES.md, "One voice at a time"): an explainer that never pauses, for `secs` of play. */
  private hintLine: { text: string; from: number; until: number; world: World } | null = null;
  hint(world: World, line: string, secs = 20): void {
    this.hintLine = { text: line, from: world.runTime, until: world.runTime + secs, world };
  }
  /** A hint lasts only in the world and the stretch of play it was raised in (a restart or a load starts a fresh clock), and never while Lane Control has the helm. */
  private hintOn(world: World): boolean {
    const h = this.hintLine;
    if (!h) return false;
    if (h.world !== world || world.runTime < h.from || world.runTime >= h.until || recovering(world.flags)) { this.hintLine = null; return false; }
    return true;
  }

  /** The Story's events (a rich field, a storm, a beacon) as a notice when they start, never the objective (sim/encounters.ts). */
  private eventSeen: Encounter | null = null;
  private eventNotice(world: World): void {
    const e = world.encounter;
    if (!world.bk || !e || e.done || e.dormant || e.id === 'scene' || e === this.eventSeen) return;
    this.eventSeen = e;
    const def = ENCOUNTERS[e.id];
    this.notify(world, { type: e.id === 'ion_storm' || e.id === 'anomaly' || e.id === 'skirmish' ? 'warning' : 'arrival', headline: e.place ?? def.name, reason: `${t(def.text)} · ${Math.round(e.dur)}s`, key: `event:${e.id}:${world.runTime.toFixed(0)}` });
  }

  note(world: World, line: string, cls = '', kind = '', points = 0): void {
    const last = this.log[this.log.length - 1];
    if (kind && last && last.kind === kind && world.time - last.at < 1.6) {
      last.n++; last.pts += points; last.at = world.time;
      last.text = `${t(kind === 'rock' ? '{n} rocks broken' : '{n} kills', { n: last.n })} · +${fmt(last.pts)}`;
      (last.el.lastChild as HTMLElement).textContent = last.text;
      last.el.classList.remove('old', 'gone');
      return;
    }
    const el = document.createElement('p');
    el.className = `new ${cls}`;
    const span = document.createElement('span');
    span.textContent = line;
    el.append(span);
    $('log-lines').append(el);
    this.log.push({ el, text: line, at: world.time, kind, n: 1, pts: points });
    while (this.log.length > LOG_LINES) this.log.shift()!.el.remove();
  }

  events(evts: GameEvent[], world: World): void {
    for (const e of evts) {
      switch (e.type) {
        case 'rockDestroyed': this.note(world, `${t(ROCK_BROKEN[e.kind] ?? 'Rock broken')} · +${e.points}${e.left !== undefined ? ` · ${t('{n}% of the ore left', { n: e.left })}` : ''}`, '', 'rock', e.points); break;
        case 'bulwarkBroken': this.note(world, `${t('Bulwark shattered')} · +${e.points}`, '', 'rock', e.points); break;
        case 'alienDestroyed': this.note(world, `${t('{name} destroyed', { name: t(e.label) })} · +${fmt(e.points)}`, 'gain', 'hull', e.points); break;
        case 'crystal': this.gain += e.value * world.stats.xpMult; this.gainT = 1.4; break;
        case 'ore': this.gain += e.value * world.stats.xpMult; this.gainT = 1.4; break;
        case 'rockMined': this.note(world, `${t('Mined clean')} · ${t('{n} scrap', { n: e.ore })}${e.cyrite ? ` · ${e.cyrite} Cyrite` : ''}`, 'gain'); break;
        case 'holdFull': this.note(world, t('Cargo hold full · sell cargo at a port'), 'hit'); break;
        case 'patched':
          this.note(world, `${t('Hull plate repaired')} · ${e.plates}/${world.stats.maxPlates} · ${t('−{n} supplies', { n: e.used })}`, 'gain');
          // the first in the Story says where the plate came from, once (sim/firstdock.ts)
          if (e.first) this.notify(world, { type: 'done', headline: 'Plate patched', reason: t('−{n} supplies · they mend the hull in flight', { n: e.used }), key: 'patch:first' });
          break;
        case 'docked': this.note(world, `${t('Docked')} · ${e.name}`, 'gain'); break;
        case 'comms': this.note(world, `${t(e.slow ? 'Ambush' : 'Channel open')} · ${t(e.from)}`, e.slow ? 'hit' : undefined); break;
        case 'commsAnswer':
          if (e.text) this.note(world, t(e.text), e.won ? undefined : 'hit');
          // the opening's notices (the lock lifted, the registry) are the cards' own Signals now, paced by the floor (sim/floor.ts);
          // the recovery's status is the objective line
          break;
        case 'storyNotice':
          if (e.corner) { this.note(world, e.reason ? `${t(e.headline)} · ${t(e.reason)}` : t(e.headline), 'gain'); break; }
          this.notify(world, { type: e.tone === 'amber' ? 'warning' : e.tone === 'red' ? 'denied' : 'arrival', headline: e.headline, reason: e.reason, key: `story:${e.headline}` });
          heard('', e.reason ? `${t(e.headline)} · ${t(e.reason)}` : t(e.headline), '');
          break;
        case 'yardDone':
          // the special moment: the new name, like a film's title, as the autopilot flies her out of Ned's yard (the title says what was done:
          // no notice before it, owner 2026-11-27)
          if (e.n === 2) this.nameCard();
          break;
        case 'jobDone':
          this.note(world, `${t('Job done')} · ${t(e.text)}`, 'gain');
          // at the port the pop-up says it (ui/jobdone.ts); at the Jump Gate a quiet notice does
          if (e.at === 'lane') this.notify(world, { type: 'done', headline: 'Job complete', reason: payLine(e.cyrite, e.supplies, e.job), key: `job:${e.id}` });
          break;
        case 'jobEnd':
          // a job that ends in the sky: green with the pay when it is done, gold when it is lost
          if (e.ok) this.notify(world, { type: 'done', headline: 'Job complete', reason: payLine(e.cyrite, e.supplies, e.name, e.partial, e.quick), key: `jobend:${e.id}` });
          // (one off the board at a dock is back up on it: nothing is lost, and the corner says how it went)
          else this.notify(world, { type: 'warning', headline: 'Job failed', reason: e.again ? 'It’s back on the board' : e.name, key: `jobend:${e.id}` });
          break;
        case 'jobShort': this.note(world, `${t('Job open')} · ${t(e.text)}`, 'hit'); break;
        // (on the road the goal line already says to fly through, and the next system's title card follows the jump: no banner for either; owner, 1 January 2027)
        case 'spool': if (!world.flags.has(ON_ROAD) || world.bk?.def.home) this.banner(t('Jump Gate'), t('Jump drive charging'), t('Fly through the gate'), 1.6, 'calm'); break;
        case 'jumped': this.jumpedRun = world.run; if (!world.flags.has(ON_ROAD)) this.banner(t('Jump'), t('Through the gate'), world.bk ? t('Bound for {dest}', { dest: t(world.bk.def.dest) }) : t('Out of the system'), 2, 'calm'); break;
        case 'pickup': this.note(world, `${t('Hull repaired')} · ${e.plates}/${world.stats.maxPlates}`, 'gain'); break;
        case 'power': this.note(world, `${t(POWER_LABEL[e.kind])} · ${t(POWER_HINT[e.kind])}`, 'gain'); break;
        case 'plasmaDown': this.note(world, t('Plasma torpedo shot down')); break;
        case 'tractor': this.note(world, t('Tractor lock · thrust away'), 'hit'); break;
        case 'bankEmpty': this.note(world, t('Laser bank low · slower fire'), 'hit'); break;
        case 'cargoLost': {
          // the opening's scripted loss (sheet E): what is left of the contract's cargo, in red
          const cg = cargoOf(world);
          const left = cg ? t('{n} Cyrite', { n: ratio(cg.onboard, cg.quota) }) : t('{n} Cyrite', { n: e.n });
          this.note(world, `${t('Cargo pods hit')} · ${left}`, 'hit');
          this.notify(world, { type: 'denied', headline: 'Cargo pods hit', reason: left, key: 'cargo' });
          break;
        }
        case 'inbound':
          this.note(world, `${t('More ships inbound')} · ${t('you can’t win this')}`, 'hit');
          this.notify(world, { type: 'denied', headline: 'More ships inbound', reason: 'you can’t win this', key: 'inbound' });
          break;
        // the hint has done its job once a torpedo has flown
        case 'torpedo': this.hintLine = null; break;
        case 'fitted':
          // the Work Bay's launcher (sheet C): brief, non-blocking, with this device's own control for it
          // a hint line under the objective, not a notice: the work bay's card has just closed (one voice at a time)
          if (e.id === 'tp_bay') this.hint(world, `${t('Torpedo launcher online')} · ${t(deviceHint('torpedo'))}`, 20);
          break;
        case 'gunsCold': {
          const reason = e.at === 'lane' ? 'Jump Gate generating a jamming field' : e.at === 'place' ? 'A civilian beacon holds every gun cold' : 'Supply hub generating a jamming field';
          this.note(world, `${t('Guns cold')} · ${t(reason)}`, 'hit');
          this.notify(world, { type: 'denied', headline: 'Guns cold', reason, key: 'guns' });
          break;
        }
        // no words for heat: the Wanted bar itself pulses, red when ships are on their way (the owner, 31 October 2026)
        case 'wanted': case 'pursuitUp': case 'eliteSeen': this.heatPulse(e.type === 'wanted' ? e.inbound : true); break;
        case 'dockDenied':
          this.notify(world, { type: 'denied', headline: 'Docking denied', reason: e.reason ?? 'Hostiles engaged · clear the fight to dock', key: 'dock' });
          break;
        case 'dockCleared':
          this.notify(world, { type: 'arrival', headline: 'Docking cleared', key: 'cleared' });
          break;
        case 'anomalyIn':
          this.notify(world, { type: 'arrival', headline: 'Something odd ahead', reason: [...(world.siteHere ? [t(NAMED[world.siteHere]!.name)] : []), ...(e.kinds as ReportKind[]).map((k) => t(REPORT_TEXT[k]))].join(' · '), key: 'anomaly' });
          break;
        case 'rackEmpty': this.retrigger($('sys-tp'), 'dry'); break;
        case 'shieldHit':
          // a bump on a built thing is a flash, not a hit: no note, no red
          if (e.source === 'solid') break;
          this.note(world, e.left > 0 ? t('Shield took it · {n} left', { n: e.left }) : t('Shield down'), e.left > 0 ? 'hit' : 'hit warn');
          this.flashHit();
          break;
        case 'shieldUp': if (e.charges >= world.stats.shieldMax) this.note(world, t('Shield up'), 'gain'); break;
        case 'regen': this.note(world, `${t('Hull regrown')} · ${e.plates}/${world.stats.maxPlates}`, 'gain'); break;
        case 'mendStart': if (world.time - this.mendNoted > MEND_QUIET) { this.mendNoted = world.time; this.note(world, t('Self-repair in progress')); } break;
        case 'mended': this.note(world, `${t('Hull repaired')} · ${e.plates}/${world.stats.maxPlates}`, 'gain'); this.retrigger($('sys-hull'), 'mended'); break;
        case 'contacts': this.note(world, plural(e.n, '{n} contact approaching', '{n} contacts approaching'), 'hit'); break;
        case 'quiet': this.note(world, t('No threats detected'), 'gain'); break;
        case 'noticed': {
          const al = world.aliens.find((a) => a.id === e.id);
          if (al) this.note(world, t('{name} has spotted you', { name: alienLabel(al) }), 'hit');
          break;
        }
        case 'damageControl': this.banner(t('Ship system'), t('Hull stable'), t('One hull plate left · repair soon'), 2, 'caution'); break;
        case 'chain': this.note(world, t('Chain {n} · score ×{m}', { n: e.count, m: e.mult }), 'gain'); break;
        case 'chase': this.note(world, t('Pirate reinforcements · run for the Jump Gate'), 'hit'); break;
        case 'squad': this.note(world, t('{name} inbound', { name: t(e.label) }), 'hit'); break;
        case 'salvage': this.note(world, `${t('Salvage')}${e.tech ? ` · ${t('{f} tech recovered', { f: faction(e.faction) })}` : ''}`, 'gain'); break;
        case 'cloak': this.note(world, t('Cloak active · enemies cannot target you'), 'gain'); break;
        case 'shipHit':
          this.note(world, `${t('Hull damaged')} · ${damageWord(e.source)}`, 'hit');
          this.flashHit();
          this.retrigger($('sys-hull'), 'hit');
          if (e.plates === 1) this.banner(t('Warning'), t('Hull critical'), t('One hull plate remaining'), 1.8);
          break;
        case 'bossWarn':
          this.note(world, t('{name} inbound', { name: t(e.name) }), 'hit');
          this.banner(t(e.hails ? 'Government signal' : 'Contact'), t(e.name), t(e.hails || e.told ? 'Capital ship approaching' : 'Cloak dropping · no warning received'), 2.6, e.hails ? 'caution corp' : 'caution');
          break;
        case 'bossSighted':
          this.note(world, t('{name} spotted', { name: t(e.name) }), 'hit');
          this.banner(t('Contact'), t(e.name), t('Capital ship spotted · keep your distance'), 4, 'caution');
          break;
        case 'bossJumped': this.note(world, t('{name} jumped out · clear', { name: t(e.name) }), 'gain'); break;
        case 'bossEvaded': this.note(world, t('Escaped {name}', { name: t(e.name) })); break;
        case 'bossArrive': this.note(world, t('{name} on intercept', { name: t(e.name) }), 'hit'); break;
        case 'bossPhase': this.banner(t('Capital ship'), t(e.phase === 2 ? 'Last stand' : 'Hull failing'), t(e.phase === 2 ? 'All weapons firing' : 'Reinforcements approaching'), 1.6); break;
        case 'bossLeft': this.note(world, t('Capital ship breaking off')); break;
        case 'captainLeft': this.note(world, t(e.text)); this.banner(t('Contact'), t(e.name), t('Turning away'), 2, 'calm'); break;
        case 'bossDestroyed':
          this.note(world, `${t('{name} destroyed', { name: t(e.name) })} · +${fmt(e.points)}`, 'gain');
          this.banner(t('Kill confirmed'), t(e.name), `+${fmt(e.points)} · ${t('battle salvage')}`, 2.4, 'calm');
          break;
        // (in the Story a rich patch of rock is the corner's to note, and a job she has just taken is the goal line's: neither is a banner's worth; owner, 1 January 2027)
        case 'sectorEvent': if ((e.id === 'rich_field' || e.id === 'scene') && world.flags.has(ON_ROAD)) { this.note(world, t(e.name)); break; } this.banner(t('System event'), t(e.name), t(e.text), 2.4, 'caution'); this.note(world, t(e.name)); break;
        case 'sectorEventEnd': this.note(world, `${t(e.name)} · ${t(e.text)}`, e.success ? 'gain' : 'hit'); break;
        case 'breach':
          this.note(world, `${t('Hull breach')} · ${t('run {n}', { n: fmt(e.score) })}`, 'hit');
          this.banner(t('Alarm'), t('Hull breach'), t('Run {n}', { n: fmt(e.score) }), 1.6);
          break;
      }
    }
  }

  private rebooting = false;
  /** Ned's yard: after the zaps the ship is shut down. The view dims and a rebooting loader fills (owner 2026-11-07). `p` 0 to 1, -1 when it is not up. */
  private reboot(p: number): void {
    const on = p >= 0;
    if (on !== this.rebooting) {
      this.rebooting = on;
      $('reboot').classList.toggle('on', on);
      if (on) { text($('rb-t'), t('Rebooting')); text($('rb-s'), t('Ship systems restoring')); }
    }
    if (on) $('rb-i').style.width = `${Math.round(Math.min(1, p) * 100)}%`;
  }

  private glitching = false;
  /** Ned's yard (owner 2026-11-06): the HUD flickers and tears while she is zapped, goes dark at the reboot and flickers back. 0: untouched. */
  private glitch(g: number): void {
    const el = $('hud');
    if (g <= 0) { if (this.glitching) { this.glitching = false; el.style.opacity = ''; el.style.transform = ''; el.classList.remove('glitch'); } return; }
    this.glitching = true;
    el.classList.add('glitch');
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.style.opacity = g >= 1 ? '0' : '0.5'; el.style.transform = ''; return; }
    el.style.opacity = g >= 1 ? '0' : Math.random() < g * 0.5 ? '0.05' : String(1 - g * Math.random() * 0.7);
    el.style.transform = `translate(${((Math.random() - 0.5) * g * 18).toFixed(1)}px, ${((Math.random() - 0.5) * g * 6).toFixed(1)}px)`;
  }

  update(world: World, sector: Sector, dt: number): void {
    this.glitch(world.yardGlitch);
    this.reboot(world.yardReboot);
    // Ned's yard can be skipped while it plays (World.yardSkippable); the button and Enter both call World.skipYard (main.ts)
    const skip = world.yardSkippable;
    if ($('yard-skip').hidden === skip) { $('yard-skip').hidden = !skip; if (skip) text($('yard-skip').firstElementChild as HTMLElement, t('Skip')); }
    this.aim.update(world, sector, dt);
    // the heading tape, with the objective on it; it also says whether this is travel or a fight
    this.guide.update(world, sector.shipNow.heading, dt);
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) $('banner').classList.remove('on');
    if (this.jumpedRun && world.run !== this.jumpedRun) { this.jumpedRun = null; if (world.bk) this.titleCard(world.bk.def); }
    // the stop's own line, once the script has it: the title card's kicker, in its tone
    if (this.titleT > 0 && world.arrivalLine && this.kicker !== world.arrivalLine) {
      this.kicker = world.arrivalLine;
      text($('tc-k'), t(world.arrivalLine.reason));
      $('tc-k').dataset.tone = world.arrivalLine.tone;
    }
    if (this.titleT > 0 && (this.titleT -= dt) <= 0) $('title-card').classList.remove('on');
    // while a jump's title card is up the rest of the HUD steps back, so the new system and its name are all there is to see;
    // a fight brings it straight back (hud.css :root.arriving). Between the gate and the new system (the jump map) it is already away,
    // so the new system never opens on the last one's HUD fading out
    document.documentElement.classList.toggle('arriving', (this.jumpedRun !== null && world.phase === 'over') || this.titleT > 0.8 && !$('title-card').classList.contains('name') && !inFight(world) && world.phase === 'play');
    this.notifier.step(dt);
    if (this.gainT > 0 && (this.gainT -= dt) <= 0) this.gain = 0;
    this.textClock += dt;
    if (this.textClock >= 0.1) { this.textClock = 0; this.updateText(world); }
    // the fixed blocks move with rotation, rows appearing and the touch layout: keep the target's readout clear of them
    this.measureClock += dt;
    if (this.measureClock >= 0.5) { this.measureClock = 0; this.measure(); }
    this.radarClock += dt;
    if (this.radarClock >= 1 / 30) {
      this.radarClock = 0;
      this.radar.draw(world, sector, this.aim.target);
      text($('radar-r'), range(this.radar.reach(world)));
    }
  }

  private updateText(world: World): void {
    this.updateSector(world);
    this.updateStock(world);
    this.updateVoyage(world);
    this.updateSystems(world);
    this.updateCentre(world);
    this.updateMode(world);
    this.updateCond(world);
    this.updateLog(world);
  }

  // ── top left: the sector ────────────────────────────────────────────────

  private updateSector(world: World): void {
    // hostiles in the sector: the ones that can shoot, not wards or freighters
    let hostiles = 0;
    for (const a of world.aliens) if (world.alive && !cloaked(a) && a.kind !== 'freighter' && !a.ward) hostiles++;
    const host = $('sec-host');
    hide(host, hostiles === 0);
    if (hostiles) text(host, plural(hostiles, '{n} hostile', '{n} hostiles'));
    if (world.seed !== this.seed) {
      this.seed = world.seed;
      text($('sec-code'), `${t('Sector')} ${10 + (world.seed % 89)}-${String(Math.floor(world.seed / 89) % 97).padStart(2, '0')}`);
    }
    const e = world.encounter;
    if (world.bk) {
      // a sortie: the system, and who holds it
      const d = world.bk.def;
      this.seed = -1;
      // at home, before the breach, she is a compliant company hauler: no Custody label yet (review 2026-12-18)
      text($('sec-code'), outlaw(world) ? placeLine(d) : t('Kellern yards · Company space'));
      text($('sec-name'), d.name);
      return;
    }
    text($('sec-name'), t(e && !e.done ? SECTOR_NAME[e.id] : 'Asteroid field'));
  }

  // ── the stores, and the bay's prompt ────────────────────────────────────

  /**
   * Krail is the stock for the refit bay, in both modes. In the Story, [B] Open
   * bay shows only once something can be fitted (the Arcade bay opens by
   * itself); under an alert it stays, locked, and says why.
   */
  private updateStock(world: World): void {
    if (world.time >= this.stockAt) {
      this.stockAt = world.time + 0.4;
      const ctx = world.bayCtx();
      this.next = cheapest(ctx)?.cost ?? 0;
      // the prompt counts the bay's suggestions you can pay for: a few, never a list to read
      this.count = quickPicks(ctx).filter((w) => blockOf(w.id, ctx) === null).length;
    }
    const n = this.count;
    const alert = world.alert(), locked = alert !== 'clear';
    text($('xp-v'), String(Math.floor(world.purse)));
    hide($('rail'), !!world.bk); // the Story's Cyrite is the fuel row
    const badge = $('upg');
    // the Story fits only at a work bay and the Arcade opens its own picks
    hide(badge, true);
    badge.classList.toggle('ready', n > 0 && !locked);
    badge.classList.toggle('locked', n > 0 && locked);
    badge.classList.toggle('red', alert === 'red');
    text($('upg-n'), n ? String(n) : '');
    text($('upg-t'), t(n > 0 && locked ? 'Bay locked' : 'Open bay'));
    text($('upg-s'), t(n > 0 && locked ? (alert === 'red' ? 'Red alert' : 'Yellow alert') : 'Upgrade ship'));
    if (n > this.shown && !locked) this.retrigger(badge, 'new');
    this.shown = n;
    const g = $('xp-gain');
    g.classList.toggle('on', this.gainT > 0.6);
    if (this.gain > 0) text(g, `+${Math.round(this.gain)}`);
  }

  // ── the Story's stores, the tank, and the threat worth a line ───────────

  private updateVoyage(world: World): void {
    const b = world.bk;
    hide($('vy-cells'), !b);
    hide($('sys-score'), !!b);
    const th = $('obj-threat');
    if (!b) { hide(th, true); hide($('heat'), true); return; }
    // the purse (Cyrite) in the status panel; jump fluid is not on the HUD (owner, 28 November 2026: a jump takes none)
    text($('v-purse'), String(Math.floor(world.cyrite)));
    // the contract's load, aboard from the first minute: the hold as a count of the quota (the opening's training holds it)
    const cg = cargoOf(world);
    hide($('sys-cargo'), !cg);
    if (cg) {
      text($('v-cargo'), `${cg.onboard.toLocaleString('en')}/${cg.quota.toLocaleString('en')}`);
      $('g-cargo').style.setProperty('--v', Math.min(1, cg.onboard / cg.quota).toFixed(2));
    }
    // the stores: supplies; they go amber when they are running low
    const sup = $('vy-supplies');
    text(sup, String(world.supplies));
    sup.classList.toggle('full', world.supplies <= LOW_SUPPLIES);
    // the objective's threat line: the nearest hostile when it is close, else how hard the Custody is looking
    const s = world.ship;
    let hostile: { label: string; d: number; faction: string } | null = null;
    for (const a of world.aliens) {
      if (cloaked(a) || a.kind === 'freighter' || a.ward) continue;
      const d = Math.hypot(a.x - s.x, a.z - s.z);
      if (!hostile || d < hostile.d) hostile = { label: t(alienLabel(a)), d, faction: a.faction };
    }
    const near = hostile && hostile.d < THREAT_NEAR ? hostile : null;
    const heat = b.heat, level = heat < 0.3 ? 1 : heat < 0.55 ? 2 : heat < 0.8 ? 3 : 4;
    const line = near ? `${t(near.d > IDENT_RANGE ? 'Unknown contact' : near.faction === 'custody' ? 'Custody patrol' : near.faction === 'gutter' ? 'Gang ship' : 'Contact')} · ${range(near.d)}` : '';
    // the system's heat, lower right: four steps, gold from the third, red at the fourth
    const lit = Math.ceil(clamp(heat, 0, 1) * 4), ht = $('heat');
    // no Wanted bar before she has broken a rule: it appears with the breach (review 2026-12-18)
    hide(ht, !outlaw(world));
    if (ht.dataset.lit !== String(lit)) ht.dataset.lit = String(lit);
    hide(th, !line);
    text(th, line);
    th.classList.toggle('hot', level >= 4 || (!!near && near.d < 110));
    const cKey = `${!!line}`;
    if (cKey !== this.centreKey) { this.centreKey = cKey; this.measure(); }

    // touch: Reverse and Roll dim while they recharge (no gauge, owner 2026-11-23)
    $('brk').classList.toggle('wait', world.ship.breakCooldown > 0);
    $('roll').classList.toggle('wait', world.ship.rollCooldown > 0);
  }

  // ── top right: ship systems ─────────────────────────────────────────────

  private updateSystems(world: World): void {
    const st = world.stats, arms = world.arms;

    // lasers: the bank
    const bank = arms.bank / st.bankMax, hot = world.powers.rapid > 0;
    const dry = arms.bank < st.bankShot && !hot;
    ticks($('g-bank'), bank, 50);
    const ph = $('sys-ph');
    ph.classList.toggle('dry', dry);
    ph.classList.toggle('low', !dry && !hot && bank < 0.25);
    ph.classList.toggle('hot', hot);
    const vb = $('v-bank');
    const pct = `${Math.round(bank * 100)}`;
    if (dry) text(vb, t('Low'));
    else if (vb.firstChild?.nodeValue !== pct || vb.childNodes.length !== 2) vb.replaceChildren(pct, Object.assign(document.createElement('small'), { textContent: '%' }));

    // torpedoes: the rack, the next round filling as it reloads, and the lock
    const tp = $('sys-tp'), vr = $('v-rack');
    hide(tp, !st.torpedoes);
    document.documentElement.classList.toggle('has-torps', st.torpedoes);
    const rack = blocks($('g-rack'), st.torpedoes ? st.torpRack : 0);
    const touchRack = blocks($('t-rack'), st.torpedoes ? st.torpRack : 0);
    if (st.torpedoes) {
      const fill = arms.rack < st.torpRack ? clamp(1 - arms.reload / st.torpReload, 0, 1) : 0;
      rack.forEach((p, i) => { p.classList.toggle('on', i < arms.rack); p.style.setProperty('--p', i === arms.rack ? fill.toFixed(2) : '0'); });
      touchRack.forEach((p, i) => p.classList.toggle('on', i < arms.rack));
      const locked = world.lock !== null;
      tp.classList.toggle('lock', locked && arms.rack > 0);
      tp.classList.toggle('empty', arms.rack === 0);
      // out of a fight a full rack is only a quiet line
      tp.classList.toggle('idle', !this.guide.fighting && arms.rack === st.torpRack && !locked);
      text(vr, arms.rack === 0 ? `${Math.max(0, arms.reload).toFixed(1)}s` : t(locked ? 'Lock' : 'Ready'));
    }

    hide($('sys-fuel'), true);
    hide($('sys-purse'), !world.bk);

    // mines: laid by themselves, out of a rack
    const mn = $('sys-mn');
    hide(mn, !st.mines);
    if (st.mines) {
      blocks($('g-mines'), st.mineMax).forEach((p, i) => p.classList.toggle('on', i < world.sys.mines.length));
      text($('v-mines'), `${world.sys.mines.length}/${st.mineMax}`);
      mn.classList.toggle('idle', !this.guide.fighting);
    }

    // the hull: plates, then shield charges, the one filling drawn part full;
    // in the arcade the plate the self-repair is on fills too, and pulses while it works
    const shields = st.shieldMax + (world.powers.shield > 0 ? 1 : 0);
    const fill = Math.round((world.shields % 1) * 10) / 10;
    const mend = world.bk ? null : world.mend;
    const mendFill = mend ? Math.round(mend.progress * 20) / 20 : 0;
    const mending = mend?.state === 'repairing';
    const key = `${world.plates}/${st.maxPlates}/${world.shields | 0}/${fill}/${shields}/${mendFill}/${mending}`;
    if (key !== this.plateKey) {
      this.plateKey = key;
      const host = $('g-plates');
      const kids: HTMLElement[] = [];
      for (let i = 0; i < st.maxPlates; i++) {
        const p = document.createElement('i');
        if (i < world.plates) p.className = 'on';
        else if (i === world.plates && (mendFill > 0 || mending)) {
          p.className = mending ? 'mend live' : 'mend';
          p.style.setProperty('--fill', `${mendFill * 100}%`);
        }
        kids.push(p);
      }
      for (let i = 0; i < shields; i++) {
        const p = document.createElement('i');
        p.className = `sh${i < (world.shields | 0) || (i >= st.shieldMax && world.powers.shield > 0) ? ' on' : ''}`;
        if (i === (world.shields | 0) && i < st.shieldMax && fill > 0) p.style.setProperty('--fill', `${fill * 100}%`);
        kids.push(p);
      }
      host.replaceChildren(...kids);
      host.setAttribute('aria-label', `${t('Hull {n} of {max}', { n: world.plates, max: st.maxPlates })}${shields ? `, ${t('shields {n}', { n: world.shields | 0 })}` : ''}`);
      text($('v-hull'), `${world.plates}/${st.maxPlates}`);
    }
    // pips run teal, then gold, then red as the hull drops: over two thirds, over a third, the rest
    const hf = world.plates / Math.max(1, st.maxPlates), hullEl = $('sys-hull');
    hullEl.classList.toggle('mid', hf <= 0.67 && hf > 0.34);
    hullEl.classList.toggle('low', hf <= 0.34);
    hullEl.classList.toggle('crit', world.plates <= 1 && world.alive);
    $('sys-hull').classList.toggle('mending', mending);
    $('vignette').classList.toggle('critical', world.plates <= 1 && world.alive);

    // score and the chain
    text($('score'), pad(world.score, 6));
    const chain = $('chain');
    chain.classList.toggle('on', world.chain >= 2);
    if (world.chain >= 2) {
      text($('chain-n'), String(world.chain));
      text($('chain-x'), `×${world.chainMult}`);
    }

    // boosters running
    const live = (Object.keys(world.powers) as Array<keyof typeof world.powers>).filter((k) => world.powers[k] > 0);
    const pk = live.map((k) => `${k}${Math.ceil(world.powers[k])}`).join()
      + (world.cloakT > 0 ? `cloak${Math.ceil(world.cloakT)}` : '');
    if (pk !== this.powerKey) {
      this.powerKey = pk;
      // a chip each: name, seconds left and a bar that drains (its full length is the longest it has been seen)
      const chip = (id: string, label: string, secs: number) => {
        const stocked = STOCKED.has(id as PowerKind);
        const full = Math.max(this.powerFull.get(id) ?? 0, secs);
        this.powerFull.set(id, full);
        const s = document.createElement('span');
        const b = document.createElement('b');
        // plating and warheads stay until used: a count and no clock
        b.textContent = stocked ? `×${Math.ceil(secs)}` : `${Math.ceil(secs)}s`;
        s.dataset.power = id;
        s.append(label, b);
        if (!stocked) {
          const bar = document.createElement('i');
          bar.style.setProperty('--left', String(Math.min(1, secs / full)));
          s.append(bar);
        }
        return s;
      };
      for (const id of [...this.powerFull.keys()]) if (!live.includes(id as never) && !(id === 'cloak' && world.cloakT > 0)) this.powerFull.delete(id);
      const chips = live.map((k) => chip(k, t(POWER_LABEL[k]), world.powers[k]));
      if (world.cloakT > 0) chips.push(chip('cloak', t('Cloak'), world.cloakT));
      $('powers').replaceChildren(...chips);
    }
    // the bars drain smoothly between the whole seconds
    for (const c of Array.from($('powers').children) as HTMLElement[]) {
      if (STOCKED.has(c.dataset.power as PowerKind)) continue;
      const id = c.dataset.power!, left = id === 'cloak' ? world.cloakT : world.powers[id as keyof typeof world.powers];
      (c.lastElementChild as HTMLElement).style.setProperty('--left', String(Math.min(1, left / (this.powerFull.get(id) || 1))));
    }

    // touch: each button's own gauge
    ticks($('t-bank'), bank, 10);
    $('fire').classList.toggle('dry', dry);

    // the panel's height places the boosters under it, and the centre block on narrow screens
    const sysKey = `${st.torpedoes}${st.mines}${shields}${!!world.bk}`;
    if (sysKey !== this.sysKey) { this.sysKey = sysKey; this.measure(); }
  }

  // ── top centre: a capital ship; top left: the objective ──────────────────────────

  private updateCentre(world: World): void {
    const b = world.command.boss, boss = $('boss');
    boss.classList.toggle('on', !!b && !b.unaware);
    if (b) {
      boss.classList.toggle('cloaked', b.cloak > 0.5);
      boss.classList.toggle('inbound', b.arriving);
      text($('boss-name'), t(b.name));
      text($('boss-cls'), t('{f} capital ship', { f: faction(b.faction) }));
      ticks($('boss-hp'), b.hp / b.maxHp, 45, 'ceil');
      const d = Math.hypot(b.x - world.ship.x, b.z - world.ship.z);
      text($('boss-hull'), b.arriving ? t('Inbound') : `${t('Hull')} ${Math.max(0, Math.round((b.hp / b.maxHp) * 100))}%`);
      text($('boss-phase'), b.arriving ? range(d) : b.leaving ? t('Breaking off') : `${t('Phase')} ${b.phase + 1}/3`);
      text($('boss-fuse'), b.arriving || b.leaving ? '' : `${t('Fuse')} ${Math.ceil(b.fuse)}s`);
    }

    const e = world.encounter, obj = $('objective');
    const bk = world.bk;
    obj.classList.toggle('on', world.alive);
    // in the Story the panel always says what to do next: an event (a rich field, a storm) is a notice, never the objective;
    // only a job's situation, which the player took on, takes the panel
    const course = !!bk && world.alive && (!e || e.done || e.dormant || e.id !== 'scene' || bk.spool > 0 || bk.dockT > 0);
    this.eventNotice(world);
    obj.classList.toggle('timer', course && !!world.gateTimer && bk!.spool === 0 && bk!.jumpT < 0);
    // a Sentinel's link or override under way: its percentage is the big number, and its bar shows, in the ring or out of it (owner, 6 December 2026)
    const ph = world.sentinelPhase;
    const charging = course && !world.gateTimer && !!world.gateRelay && !!world.wakeRelay && bk!.spool === 0 && bk!.jumpT < 0
      && (world.uplinking || world.uplinkShown > 0 || ph === 'connect' || ph === 'force' || ph === 'trust');
    obj.classList.toggle('charge', charging);
    const event = !!e && !e.done && !e.dormant;
    obj.classList.toggle('course', (course && bk.spool === 0 && bk.dockT === 0 && bk.jumpT < 0) || (!bk && !event));
    obj.classList.toggle('event', event && !course);
    const les = world.alive ? lessonOf(world) : null;
    obj.classList.toggle('lesson', !!les);
    // the Story's simple objective (minimal) puts these back each frame it runs
    obj.classList.remove('minimal');
    $('obj-go').hidden = true;
    // the autopilot: a calm line under the title while it flies her (sim/autopilot.ts); the panel itself is the switch
    const ap = $('obj-auto');
    if (ap.hidden === world.autopilot) {
      ap.hidden = !world.autopilot;
      text(ap.querySelector('b')!, t('Autopilot'));
      text(ap.querySelector('small')!, t('Steer to take over'));
    }
    obj.classList.toggle('auto', world.autopilot);
    if (!obj.title) obj.title = t('Autopilot to the objective (G)');
    // on a touch screen the lesson's button glows, so the hint points at something you can see
    const teach = les?.hint;
    $('fire').classList.toggle('teach', teach === 'fire' || teach === 'guns');
    $('torp').classList.toggle('teach', teach === 'torpedo' || teach === 'guns');
    $('roll').classList.toggle('teach', teach === 'roll');
    text($('obj-k'), les ? (cargoOf(world) ? t('Contract {id}', { id: CONTRACT_ID }) : t('Training {n}/{m}', { n: les.n, m: les.of })) : t('Objective'));
    if (les) {
      // the first minutes: one thing to do, where it is, and how to do it on this device
      obj.classList.add('on', 'course');
      obj.classList.remove('event');
      const s = world.ship, m = les.mark;
      text($('obj-t'), t(les.line));
      text($('obj-left'), m ? range(Math.hypot(m.x - s.x, m.z - s.z)) : '');
      ticks($('obj-p'), les.progress, 30);
      // the work order, live (sim/contract.ts): what is in the hold, and what the work bay has counted. Never one number for both.
      const cg = cargoOf(world);
      text($('obj-s'), cg ? cargoLine(cg) : '');
      const hint = this.hintOn(world) ? `<li><span class="hint">${this.hintLine!.text}</span></li>` : '';
      const html = `${hint}<li>${LESSON_HINT[les.hint]!.map(([c, k]) => `<span class="${c}">${t(k)}</span>`).join('')}</li>`;
      const list = $('obj-list');
      if (list.innerHTML !== html) list.innerHTML = html;
    } else if (bk && course) {
      // the Breakout's course: the Jump Gate, or what is happening at one of the two places
      const s = world.ship;
      const dl = Math.hypot(bk.lane.x - s.x, bk.lane.z - s.z);
      if (bk.jumpT >= 0) {
        text($('obj-t'), t('Jump')); text($('obj-left'), ''); ticks($('obj-p'), 1, 30); text($('obj-s'), t('Through the gate'));
      } else if (bk.spool > 0) {
        text($('obj-t'), t('Jump drive')); text($('obj-left'), `${Math.max(0, bk.spoolNeed - bk.spool).toFixed(1)}s`);
        ticks($('obj-p'), bk.spool / bk.spoolNeed, 30); text($('obj-s'), t(world.spoolKnockT > 0 ? 'Hit · the drive lost charge · break contact' : 'Jump drive charging · fly through the gate'));
      } else if (bk.dockT > 0) {
        text($('obj-t'), bk.port?.name ?? ''); text($('obj-left'), '');
        ticks($('obj-p'), bk.dockT / DOCK_TIME, 30); text($('obj-s'), t('Docking clamps'));
      } else if (bk.def.expanse && world.raids) {
        // the Expanse (sim/expanse.ts): no story to follow. A raid on, the next one coming, or a hub to make for
        // ...and a course she has set (a job off a hub's board, a place picked on the Navigation screen) is the headline between raids
        const rd = world.raids, near = rd.nearest(world), here = !!near && near.d < HUB_REACH;
        const set = coursePlace(world), off = set ? Math.hypot(set.x - s.x, set.z - s.z) : 0;
        const gate = `${t('Gate to the next sector')} · <b>${range(dl)}</b>`;
        text($('obj-t'), t(rd.live ? 'Raiders inbound' : set ? set.name : here ? 'At a hub' : bk.def.name));
        text($('obj-left'), rd.live ? t('{n} ships', { n: rd.live }) : set ? range(off) : '');
        ticks($('obj-p'), rd.live ? 0.5 : here ? 1 : Math.min(1, Math.max(0, 1 - dl / bk.def.lane)), 30);
        text($('obj-s'), t('Hubs {n}/3 · Raids {m}', { n: rd.found.size, m: rd.broken }));
        const lines = [
          set && rd.live ? `${t(set.name)} · <b>${range(off)}</b>` : set?.id === POST_COURSE ? t(set.line) : '',
          near && !here ? `${t('Supply hub')} · ${esc(near.name)} · <b>${range(near.d)}</b>` : here ? `<span class="hint">${t('Safe here · top up, refit, rest')}</span>` : '',
          rd.live ? '' : here ? '' : `${t('Next raid')} · <b>~${Math.ceil(rd.eta(world.runTime) / 5) * 5}s</b>`,
          gate,
        ].filter(Boolean);
        const html = lines.slice(0, 2).map((l) => `<li>${l}</li>`).join('');
        const list = $('obj-list');
        if (list.innerHTML !== html) list.innerHTML = html;
      } else {
        // the one thing to do now, and at most two quiet lines under it; the title itself is sim/objective.ts's
        const title = () => { const ti = courseTitle(world); return ti ? t(ti.text, ti.vars) : ''; };
        // what the stop asks now (sim/world.ts storyGoal): its line while its beat is to come, then the way out
        const goal = world.storyGoal();
        // a hub system: the gate's needs and the places on the scan, each with where it is (sim/hubboard.ts)
        const board = bk.def.hub ? hubBoard(world) : null;
        // the first system past Cerro: the audit dock is the course until Sam's code has lifted the owner lock
        const aud = lockLifted(world.flags) ? undefined : world.seenPlaces().find((p) => p.kind === 'audit');
        const da = aud ? Math.hypot(aud.x - s.x, aud.z - s.z) : 0;
        if (aud) {
          // Lane Control has the helm (sim/recovery.ts): the objective says so, instead of a notice
          text($('obj-t'), title());
          text($('obj-left'), range(da));
          ticks($('obj-p'), Math.max(0, 1 - da / (bk.def.lane * 0.65)), 30);
        } else if (paintAt(world)) {
          // the autopilot is overridden and the hull is still the company's: Ned's yard, free, is the course
          const pt = bk.yard!, dpt = Math.hypot(pt.x - s.x, pt.z - s.z);
          // in the ring the work is on: say so, so she holds still
          text($('obj-t'), title());
          text($('obj-left'), world.yardPhase > 0 ? '' : range(dpt));
          ticks($('obj-p'), Math.max(0, 1 - dpt / (bk.def.lane * 0.65)), 30);
        } else if (world.letterDue) {
          // after the work, until the old letter is read: Ned has the helm and the word, and the relay waits for the letter that names it
          text($('obj-t'), title());
          text($('obj-left'), '');
          ticks($('obj-p'), 0, 30);
        } else if (world.standoff?.live) {
          // a patrol has told her to stop (sim/standoff.ts): how long they'll wait, or how long they're aboard
          const so = world.standoff;
          text($('obj-t'), title());
          text($('obj-left'), `${Math.ceil(so.left)} s`);
          ticks($('obj-p'), so.state === 'board' ? 1 - so.left / ABOARD : so.left / PATIENCE, 30);
        } else if (world.courseStory && !bk.chase) {
          // the stop's story place (sim/places.ts): what to do there, and how far, or how much of the hold is done
          const sp = world.courseStory, dsp = Math.hypot(sp.x - s.x, sp.z - s.z), hold = 'hold' in sp.def.act ? sp.def.act.hold : 0;
          text($('obj-t'), title());
          text($('obj-left'), hold && dsp <= sp.def.r ? `${Math.ceil(hold * (1 - sp.held))} s` : range(dsp));
          ticks($('obj-p'), hold && dsp <= sp.def.r ? sp.held : Math.max(0, 1 - dsp / bk.def.lane), 30);
        } else if (world.here && world.areaJobWaits && !bk.chase) {
          // a hub place whose job waits on its call: the place is where the marker points, so it is the line too (owner, 8 December 2026)
          const h = world.here, dh = Math.hypot(h.x - s.x, h.z - s.z);
          text($('obj-t'), title());
          text($('obj-left'), range(dh));
          ticks($('obj-p'), Math.max(0, 1 - dh / h.r), 30);
        } else {
          // a stop's script names the next place (sim/script.ts); the chase still comes first
          // ...in a hub system, the gate's first need not met is the line, with the range to where it is done (sim/hubboard.ts)
          const hbNow = board?.now;
          const named = !bk.chase ? (board ? (hbNow ? t(hbNow.text) : undefined) : goal.main) : undefined;
          // the gate waits on a relay not yet answered: the mast is the course, with its range
          const mast = world.gateRelay;
          // a gate rebooting or opening: its countdown is the number on the right, and the bar fills as it runs
          const gt = world.gateTimer;
          // a relay she wakes herself (sim/uplink.ts): the uplink is the objective, ahead of the stop's own line, and its charge the bar
          const wake = mast && world.wakeRelay ? world.uplinkShown : -1;
          text($('obj-t'), title());
          // the gate's range only beside a line about the gate: a story line ("find the Warden's record") never borrows it (the owner read 25 km as a story place's)
          const gateLine = !named || goal.out;
          const hbAt = !bk.chase ? hbNow?.at : null;
          text($('obj-left'), gt ? clock(gt.left) : wake >= 0 && (world.uplinking || wake > 0 || ['connect', 'force', 'trust'].includes(world.sentinelPhase)) ? `${Math.floor(wake * 100)}%` : mast ? range(Math.hypot(mast.x - s.x, mast.z - s.z)) : hbAt ? range(Math.hypot(hbAt.x - s.x, hbAt.z - s.z)) : board ? '' : gateLine ? range(dl) : '');
          ticks($('obj-p'), gt ? 1 - gt.left / gt.total : wake >= 0 ? wake : 1 - dl / bk.def.lane, 30);
        }
        text($('obj-s'), world.letterDue ? '' : world.standoff?.live ? t(world.standoff.line) : recovering(world.flags) ? t('Controls locked · Recovery autopilot active') : bk.chase ? t('Reinforcements inbound · break contact')
          // the charge is running: ADA-1 is the one talking to it, unless she has been let rest (sentient-ship plan)
          : world.callDue ? t(world.callDue.why, { who: world.callDue.who })
          : world.uplinkBlock === 'Break the rock off the Sentinel' ? t('Shoot the rock · then hold in the ring')
          : world.uplinking ? t(world.flags.has('implant_burned') ? 'Ada’s key · by hand' : 'ADA-1 · talking to the Sentinel')
          : world.gateWhy === 'resetting after the key' ? t('Jump Gate resetting')
          // (the countdown is the number beside the title, and the range is under it: this line says neither again)
          : world.gateWhy === 'the gate is rebooting' ? t('Jump Gate rebooting')
          : world.gateWhy === 'the gate is opening' ? t('Jump Gate opening')
          : board && !board.open ? `${t('Jump Gate locked')} · ${t('{n} of {m} done', { n: board.met, m: board.of })}`
          : world.gateWhy ? `${t(bk.def.hub ? 'Jump Gate locked' : 'Jump Gate shut')} · ${t(world.gateWhy, { who: world.gateWho })}${world.gateEta > 0 ? ` · ${t('opens in {t}', { t: clock(world.gateEta) })}` : ''}` : '');
        const lines: string[] = [];
        if (paintAt(world)) {
          lines.push(`${t('Make her yours')} · ${t('free')}`);
        }
        if (!board) lines.push(...goal.quiet);
        // first, so a phone (which shows one line) shows it while it lasts
        if (this.hintOn(world)) lines.unshift(`<span class="hint">${this.hintLine!.text}</span>`);
        // a silent run (sim/cordon.ts): the exposure, first (before a hint), while the cordon has not seen her (caution gold, then threat red)
        const cd = world.cordon;
        if (cd?.state === 'cold') lines.unshift(`<span class="${cd.exposure > 0.5 ? 'threat' : 'caution'}">${t(cd.launch ? (cd.shaded ? 'In the launch’s shadow · keep close' : cd.inside ? 'In a sweep · back beside the launch' : 'Scan cordon · fly in the launch’s shadow') : cd.inside ? 'In a sweep · coast, drive cold' : 'Custody cordon · coast through the sweeps')} · <b>${t('exposure {n}%', { n: Math.round(cd.exposure * 100) })}</b></span>`);
        for (const j of world.jobs) lines.push(`${t('Job')} · ${t(j.text)}`);
        // a place asleep in the sky: off the course, there if the ship wants it
        if (e && e.dormant && e.place) lines.push(`${t('Off the course')} · ${t(e.place)} · <b>${range(Math.hypot(e.x - s.x, e.z - s.z))}</b>`);
        const sc = world.stage;
        if (sc?.onScope) lines.push(`${t('On the scope')} · ${t(sc.def.name)} · <b>${range(Math.hypot(sc.x - s.x, sc.z - s.z))}</b>`);
        if (bk.port && bk.docks === 0 && !paintAt(world) && !board) lines.push(`${t('Dock at {port} (optional)', { port: esc(bk.port.name) })} · <b>${range(Math.hypot(bk.port.x - s.x, bk.port.z - s.z))}</b>`);
        const html = lines.slice(0, board ? 6 : 2).map((l) => `<li>${l}</li>`).join('');
        const list = $('obj-list');
        if (list.innerHTML !== html) list.innerHTML = html;
        $('objective').classList.remove('board');
        this.minimal(world, board, lines);
      }
    } else if (e && !e.done && e.id === 'scene' && world.stage) {
      // a situation's goal: the line the call took on, the time left, and where it stands
      const st = world.stage, d = Math.hypot(e.x - world.ship.x, e.z - world.ship.z);
      text($('obj-t'), st.line);
      text($('obj-left'), st.left > 0 ? `${Math.ceil(st.left)}s` : '');
      ticks($('obj-p'), e.progress, 30);
      text($('obj-s'), st.status ? `${st.status} · ${range(d)}` : st.def.goal.kind === 'follow' ? t(d < e.r ? 'Staying with it' : 'Catch up with it') : d < e.r ? t(st.ready ? 'Holding' : st.def.goal.give ? 'Not enough aboard' : 'Hold still') : `${e.label} · ${range(d)}`);
    } else if (e && !e.done) {
      const def = ENCOUNTERS[e.id];
      const left = Math.max(0, Math.ceil(e.dur - e.t));
      text($('obj-t'), t(def.name));
      text($('obj-left'), `${left}s`);
      const p = e.id === 'distress' || e.id === 'derelict' || e.id === 'convoy' ? e.progress : 1 - e.t / e.dur;
      ticks($('obj-p'), p, 30);
      const d = Math.hypot(e.x - world.ship.x, e.z - world.ship.z);
      const inside = d < e.r;
      text($('obj-s'), e.id === 'distress' ? (inside ? t('Holding position at the beacon') : `${t('Reach the beacon')} · ${range(d)}`)
        : e.id === 'derelict' ? (inside ? t('Salvaging') : `${t('Move closer to salvage')} · ${range(d)}`)
        : e.id === 'convoy' ? t('{n}/3 freighters', { n: Math.round(e.progress * 3) })
        : e.id === 'anomaly' ? t('Keep clear of the core')
        : t(def.text));
    } else if (!bk) {
      // the arcade between events: how long you have lasted, and the Krail toward the next refit, which opens by itself
      const sec = Math.floor(world.runTime);
      text($('obj-t'), t('Survive'));
      text($('obj-left'), `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`);
      ticks($('obj-p'), this.next ? Math.min(1, world.krail / this.next) : 1, 30);
      text($('obj-s'), `${t('Upgrade')} · ${Math.floor(world.krail)}/${this.next || '—'}`);
      const list = $('obj-list');
      if (list.innerHTML) list.innerHTML = '';
    }
  }

  // ── bottom right: the mode, and the log ─────────────────────────────────

  /**
   * The ship's alert (World.alert), the same test the refit bay opens on:
   * clear shows nothing at all; yellow alert when you are being observed
   * (hulls near or looking you over); red alert when you are being directly
   * targeted.
   */
  private updateMode(world: World): void {
    const a = world.alert();
    // a capital ship sighted and not yet aware of you: the card is teal and quiet, then turns yellow as it starts to notice you
    const cap = world.alive ? world.command.boss : null, sighted = cap?.unaware ? cap : null;
    const calm = a === 'clear' && !!sighted;
    const sub = sighted
      ? a === 'yellow' ? t('{name} is becoming suspicious', { name: t(sighted.name) })
        : `${t(sighted.name)} · ${range(Math.hypot(sighted.x - world.ship.x, sighted.z - world.ship.z))} · ${sighted.jumpT > 0 ? t('Jumping') : `${t('Leaves in')} ${Math.ceil(sighted.stay)}s`}`
      : t(a === 'red' ? 'You are being targeted' : 'You are being observed');
    // inside the gate's or the depot's safe ring: the card says so, teal and quiet, and nothing is firing
    const safe = world.alive ? world.safe : null;
    const held = world.alive && world.dockHeld;
    const word = !world.alive ? 'Hull breach' : held ? 'Docking denied' : safe ? 'Safe here' : calm ? 'Capital ship spotted' : a === 'red' ? 'Red alert' : 'Yellow alert';
    const engaged = held ? world.engaged() : 0;
    const note = held ? (engaged > 0 ? plural(engaged, '{n} hostile engaged', '{n} hostiles engaged') : t('Until the fight is over')) : safe ? t(safe === 'lane' ? 'The gate’s field holds every gun cold' : safe === 'place' ? 'A civilian beacon holds every gun cold' : 'The depot’s field holds every gun cold') : sub;
    // a capital ship's choice, in the player's first runs: the two ways it goes, and what each costs
    const teach = !!sighted && !safe && !held && this.capitalHelp && a !== 'red';
    const key = `${a}${word}${note}${safe ?? ''}${held}${teach}`;
    if (key === this.modeKey) return;
    this.modeKey = key;
    const mode = $('mode');
    mode.className = `glass ${held ? 'yellow' : calm || safe ? 'sighted' : a}${sighted && !safe ? ' cap' : ''}`;
    hide(mode, a === 'clear' && !calm && !safe && !held);
    text($('mode-t'), t(word));
    text($('mode-s'), note);
    const chips = $('mode-c');
    hide(chips, !teach);
    if (teach) {
      chips.replaceChildren(
        Object.assign(document.createElement('span'), { className: 'chip', textContent: t('Stay clear · +score · next one sooner') }),
        Object.assign(document.createElement('span'), { className: 'chip', textContent: t('Fight · bounty and tech') }),
      );
    }
    // a step up or down lights the card once, so a change is seen and not only read
    const lvl = `${mode.hidden}${mode.className}${word}`;
    if (!mode.hidden && lvl !== this.modeLvl) this.retrigger(mode, 'enter');
    this.modeLvl = lvl;
  }

  /** The place's effects on the ship, in the ship's words: nothing for what only looks like something. */
  private updateCond(world: World): void {
    const warns = world.alive ? world.warnings : [];
    const key = (world.siteHere ?? '') + world.conditions.map((c) => c.kind).join() + warns.join() + world.weightFuel;
    if (key === this.condKey) return;
    this.condKey = key;
    const el = $('cond');
    hide(el, !key);
    // what the place does to the ship: a plus in teal for what helps, a minus in dull gold for what hurts
    const site = world.siteHere ? [NAMED[world.siteHere]!.name] : [];
    const fx = world.conditions.map((c) => ({ good: REPORT_GOOD.has(c.kind), text: REPORT_TEXT[c.kind] }));
    // the ship's own trouble, quiet and dull gold: the stores and the weight (it flies on, worse)
    const warn = warns.map((w) => t(SHIP_WARN[w]));
    el.replaceChildren(
      ...site.map((l) => { const d = document.createElement('div'); d.textContent = t(l); return d; }),
      ...fx.map((f) => { const d = document.createElement('div'); d.className = f.good ? 'good' : 'bad'; d.textContent = `${f.good ? '+' : '−'} ${t(f.text)}`; return d; }),
      ...warn.map((l) => { const d = document.createElement('div'); d.className = 'warn'; d.textContent = l; return d; }),
    );
  }

  private updateLog(world: World): void {
    for (const l of this.log) {
      const age = world.time - l.at;
      l.el.classList.toggle('old', age > 2.5);
      l.el.classList.toggle('gone', age > LOG_LIFE);
      if (age > 0.3) l.el.classList.remove('new');
    }
  }

  // ── helpers ─────────────────────────────────────────────────────────────

  private measure(): void {
    const h = $('systems').offsetHeight;
    if (h) $('hud').style.setProperty('--sys-h', `${h}px`);
    this.aim.layout([$('systems'), $('sensors'), $('objective'), $('log'), $('centre'), $('fire'), $('torp'), $('roll'), $('brk')]);
  }

  /** Play a class's CSS animation again from the start (ui/replay.ts: no forced layout). */
  private retrigger(el: HTMLElement, cls: string): void {
    replay(el, cls);
  }

  private gateTimer = 0;

  /** The Wanted bar pulses once: gold, or red when ships are on their way. */
  private heatPulse(inbound: boolean): void {
    const el = $('heat');
    el.classList.toggle('hot', inbound);
    this.retrigger(el, 'pulse');
  }

  private flashHit(): void {
    this.retrigger($('vignette'), 'hit');
  }

  /** The quiet centre message (ui/notify.ts); the corner keeps the fact after it fades. */
  private notify(world: World, n: Notice): void {
    this.world = world;
    this.notifier.notify(n, world.time);
  }

  /** A line for the corner log, for a centre message that was pushed out or could not show. */
  private cornerLine(line: string): void {
    if (this.world) this.note(this.world, line);
  }

  /**
   * The Story's objective, kept simple (the owner's HUD & Navigation brief, 4 December 2026): a chapter label with small
   * pips, one title, and the way there: the course's symbol, its range in amber and a dial that points to it from the nose.
   * The checklist, the quiet lines, the jobs and the repeated ranges are gone; a tip shows while it is current, and a line
   * that is a danger now (a scan cordon, the chase) stays. The Navigation screen (M) is where she picks the course.
   */
  private minimal(world: World, board: Board | null, lines: string[]): void {
    const bk = world.bk!, s = world.ship;
    // the chapter label: in a hub, the dark gate and a pip for each thing it needs; elsewhere, where she is
    const k = $('obj-k');
    const pips = board ? Array.from({ length: board.of }, (_, i) => `<i class="pip${i < board.met ? ' on' : ''}"></i>`).join('') : '';
    const label = board ? t(board.open ? 'Jump Gate open' : 'Jump Gate locked') : t(bk.def.name);
    const kh = `<span>${esc(label)}</span>${pips ? `<span class="pips">${pips}</span>` : ''}`;
    if (k.innerHTML !== kh) k.innerHTML = kh;
    // the way there
    const g = guideTarget(world);
    const go = $('obj-go');
    go.hidden = !g;
    if (g) {
      const f = fix(s.x, s.z, s.heading, g.x, g.z);
      const sym = symOf(g);
      const cls = `sym ${sym} on`;
      if ($('obj-go-s').className !== cls) $('obj-go-s').className = cls;
      text($('obj-go-d'), range(f.dist));
      $('obj-dial-n').setAttribute('transform', `rotate(${(-f.rel * 180 / Math.PI).toFixed(0)})`);
    }
    // a course she set on the Navigation screen is the headline; the story's objective waits under it
    const c = coursePlace(world);
    if (c && g && Math.abs(g.x - c.x) < 0.5 && Math.abs(g.z - c.z) < 0.5) {
      text($('obj-t'), t(c.name));
      const st = storyTarget(world);
      text($('obj-s'), st ? t('{name} stays your objective', { name: t(st.name) }) : '');
    }
    // a range on the title's right is the course's, now said below it: only a clock or a charge stays there
    if (/\d (k?m)$/.test($('obj-left').textContent ?? '')) text($('obj-left'), '');
    // the sub-line only while it is urgent or under way (the chase, the recovery, a charge, a gate's clock)
    const sub = c ? '' : $('obj-s').textContent ?? '';
    if (/^(Jump Gate locked|Jump Gate dark)/.test(sub) || /^(Jump Gate shut|Sprungtor zu)/.test(sub)) text($('obj-s'), '');
    // the list: a tip while it is current, and a danger now; nothing else
    const keep = lines.filter((l) => /class="(hint|threat|caution)"/.test(l)).slice(0, 2).map((l) => `<li>${l}</li>`).join('');
    const list = $('obj-list');
    if (list.innerHTML !== keep) list.innerHTML = keep;
    $('objective').classList.add('minimal');
  }

  /** A jump arrival: the new system's name, like a film's title, while the camera sweeps over it (render/sector.ts). */
  private titleCard(d: { name: string; kind: SystemKind; system?: string; home?: boolean; netted?: boolean; escaped?: string | null; log?: string | null; hub?: { question: string; stop?: string } }): void {
    // the kind of system, and the kind of place it is (content/skies.ts), until the stop's own arrival line takes the kicker
    text($('tc-k'), placeLine(d));
    delete $('tc-k').dataset.tone;
    this.kicker = null;
    text($('tc-t'), d.name);
    // one line under the name at most (owner, 12 December 2026: the arrival had too much going on): a hub's cold open asks the
    // region's question (content/hubs.ts); elsewhere Juno's own line for the place (content/log.ts), or what she got away from
    // on the jump in (sim/journey.ts ESCAPED_LINES)
    const line = d.hub ? t(d.hub.question) : d.log ? `“${t(d.log)}”` : d.escaped ? t(d.escaped) : '';
    text($('tc-q'), d.hub ? line : '');
    text($('tc-l'), !d.hub && d.log ? line : '');
    text($('tc-s'), !d.hub && !d.log ? line : '');
    const el = $('title-card');
    el.classList.remove('on', 'name');
    void el.offsetWidth;
    // a line of hers takes a little longer to read, and a hub's question longer again
    const secs = TITLE_SECS + (d.hub ? COLD_OPEN_SECS : d.log ? 2 : 0);
    el.style.setProperty('--tc-secs', `${secs}s`);
    el.classList.add('on');
    this.titleT = secs;
  }

  /** Ned's yard is done (sim/postjump.ts YARD_TITLE_AT): the new name in the arrival title card's style, with what was done as its last line. */
  private nameCard(): void {
    // the title takes the centre: no notice may sit under or across it
    this.notifier.clear();
    text($('tc-k'), t('Ned’s yard · work done'));
    text($('tc-t'), 'WAYWARD');
    text($('tc-s'), t('Reprogrammed · Repainted · Renamed'));
    text($('tc-l'), '');
    text($('tc-q'), '');
    const el = $('title-card');
    el.classList.remove('on');
    el.classList.add('name');
    void el.offsetWidth;
    el.style.setProperty('--tc-secs', `${TITLE_SECS - 0.5}s`);
    el.classList.add('on');
    this.titleT = TITLE_SECS - 0.5;
  }

  private banner(kicker: string, title: string, sub: string, secs: number, tone = ''): void {
    text($('banner-k'), kicker);
    text($('banner-t'), title);
    text($('banner-s'), sub);
    const b = $('banner');
    b.className = '';
    void b.offsetWidth;
    b.className = `on ${tone}`;
    this.bannerT = secs;
  }
}

