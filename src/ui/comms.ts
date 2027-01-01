import type { Contact } from '../sim/bosses';
import type { Caller, GlassRole, Open } from '../sim/comms';
import type { LedgerRow } from '../sim/contract';
import { NEON_CSS } from './colors';
import { artImg } from './art';
import { CALLOWAY_ID, CONTACTS, HUB_REGION, PLACE_SCENES, memoryOf } from '../content/art';
import { BOARDS } from '../content/board';
import { faceOf } from '../content/faces';
import { faceSvg } from './face';
import { $, GUARD, guarded, h, keys, type PadEdges } from './dom';
import { INK } from './palette';
import { num, t } from '../i18n';
import { FACTION_NAME } from './hud';
import { arrive, bars, settle } from './arrive';

// ── the comms panel ───────────────────────────────────────────────────────
// Grown out of the hail panel: every channel opened to the ship, drawn the
// same way, as a transmission received rather than a dialogue box. A header
// (incoming transmission; the caller's sigil, name and the kind of call,
// stamped red when they mean harm), what they say, kept short; the read
// (their strength against yours, who is out there, their cargo, an intent
// estimate), and the choices as a list: each with chips for what it brings,
// what it costs, a word for its odds (the read's hidden truth folded in),
// and, greyed out, what it still needs. The choices are numbered 01 on, the
// highlighted one on an amber bar. The sentence under a choice shows on the
// highlighted row only: the chips are enough to play by.
// An ambush shows a draining bar: the world is slowed, not stopped.
//
// It draws a view, not the sim's types, so the arcade's capital-ship hail
// (engage or evade) comes through the same panel. Keys 1–6 answer, the
// arrows and Enter choose, a pad's stick and A, a tap. Like every panel it
// ignores input for its first moments and never answers a held key.

export interface CommsChoice {
  label: string;
  hint: string;
  /** What follows, for the hail's bounty and salvage lines. */
  lines: string[];
  /** Costs, then a word for the odds. */
  tags: string[];
  /** What it brings if it comes off, in a few words each. */
  gains: string[];
  ok: boolean;
  needs: string[];
  /** The answer's tone: a fight draws red on the opening's sheets. */
  tone?: string;
  /** The kind of risk, in words: it stands in for the odds word. */
  risk?: string;
  /** Cannot be undone: red tag, and the key is held to confirm (pop-up guidelines v0.1). */
  end?: boolean;
  /** The outcome tag: one or two words. */
  tag?: string;
}

export interface CommsView {
  kick: string;
  title: string;
  sub: string;
  colour: string;
  /** Red panel: someone means harm. */
  alert: boolean;
  /** One line, for a glance: what is happening. */
  gist: string;
  /** Contract rows under the text (label, amount or word, tone), or none. */
  ledger: Row[];
  /** The registry notice's layout (its own panel), or null for an ordinary card. */
  reg: RegView | null;
  /** The opening's Neon Glass sheet (its own panels), or null for an ordinary card. */
  sheet: SheetView | null;
  text: string;
  /** What the ship's state adds to the call: behind the (i), not on the panel. */
  more: string;
  read: { them: number; you: number; bars: boolean; rows: Array<[string, string]> } | null;
  choices: CommsChoice[];
  /** A named captain's portrait, as SVG (null: nobody to show). */
  face: string | null;
  /** Pictures from src/art, by name; each is used only if the build has the file (ui/art.ts). */
  art: ArtRef;
  /** The arcade's capital-ship hail: F engages and E evades, as they always have. */
  arcade?: boolean;
}

/** Which pictures a call could show: a portrait, the caller's emblem, the first hull on the read. */
export interface ArtRef { /** The region whose relay is asking (a Sentinel handshake card: `relays/<region>`). */ relay?: string | null; /** Ada's memory (1 to 8) whose still tops this letter card. */ memory?: string | null; /** The place scene a card that opens at a place shows beside it (a `jobs` picture, content/art.ts PLACE_SCENES). */ scene?: string | null; portrait: ['captain' | 'contact', string] | null; emblem: string | null; ship: string | null; /** The hull drawn for this caller (`lancer-calloway`), tried before `ship`. */ owned?: string | null; scarred?: boolean }
const NO_ART: ArtRef = { portrait: null, emblem: null, ship: null };

/** The pictures a card could show, worked out from the card alone. */
export function artOf(d: Open['def']): ArtRef {
  const captain = d.id.startsWith('captain:') ? d.id.slice(8) : d.caller === 'calloway' ? CALLOWAY_ID : null;
  const contact = d.id in CONTACTS ? CONTACTS[d.id] ?? d.id : null;
  // whoever the card says is calling, by name, before the picture drawn for the card itself: the Governor looked like somebody else at the Tollgate
  const portrait: ArtRef['portrait'] = captain ? ['captain', captain] : faceOf(d.from) ?? (contact ? ['contact', contact] : null);
  const emblem = d.caller === 'calloway' ? 'office' : d.caller !== 'unknown' && d.caller !== 'captain' ? d.caller
    : /^The Voice/.test(d.from) ? 'voice' : /^The Thren/.test(d.from) ? 'thren' : null;
  const board = BOARDS.find((b) => b.cards.includes(d.id));
  return { relay: board ? HUB_REGION[board.stop] ?? null : null, memory: memoryOf(d.id), scene: PLACE_SCENES[d.id] ?? null, portrait, emblem, ship: d.ships?.[0]?.variant ?? null, owned: d.ships?.[0] ? `${d.ships[0].variant}-${d.caller}` : null, scarred: (d.scars ?? 0) > 0 };
}

const CALLER_CSS: Record<Caller, string> = {
  custody: NEON_CSS.custody, gutter: NEON_CSS.gutter, office: NEON_CSS.office,
  frontier: INK.teal, guild: INK.amber, kellern: INK.krail, miners: INK.white, calloway: INK.red, captain: INK.red, unknown: INK.white2, core: INK.ochre, sentinel: INK.teal,
};
const KIND_WORD: Record<string, string> = {
  captain: 'Named captain', trade: 'Trade', plea: 'Plea', job: 'Job offer', warning: 'Warning', shakedown: 'Shakedown', checkpoint: 'Checkpoint', distress: 'Distress call', rumour: 'Rumour', offer: 'Offer',
};
const HOSTILE = new Set(['shakedown', 'checkpoint', 'captain']);

/** A word for a chance, never a number: a gamble should feel like one. */
export function oddsWord(p: number): string {
  return t(p >= 0.8 ? 'Likely to succeed' : p >= 0.6 ? 'Good chance' : p >= 0.4 ? 'Even chance' : p >= 0.2 ? 'Low chance' : 'Very unlikely');
}

/** The first sentence of a call, trimmed to ten words: the glance line for a card that has no gist of its own. */
export function gistOf(d: Pick<Open['def'], 'gist' | 'title'>, text: string): string {
  if (d.gist) return t(d.gist);
  const first = text.replace(/[“”"]/g, '').split(/(?<=[.!?])\s/)[0] ?? '';
  const words = first.trim().split(/\s+/);
  return words.length > 10 ? `${words.slice(0, 10).join(' ').replace(/[,;:]$/, '')}…` : first.trim() || t(d.title);
}

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** The glance line, unless the call already says it: a gist that is the title, or a piece of the quote, would only repeat it. */
export function glanceLine(gist: string, title: string, text: string): string {
  const g = plain(gist);
  return !g || g === plain(title) || plain(text).includes(g) ? '' : gist;
}

/** A ledger row's figure: cargo in Cyrite, credit in CR (the two are never one number), or a word. */
function ledgerValue(r: LedgerRow): string {
  const amount = r.n ?? r.cr;
  if (amount === undefined) return t(r.v ?? '');
  return (amount < 0 ? '−' : '') + t(r.n !== undefined ? '{n} Cyrite' : '{n} CR', { n: Math.abs(amount) });
}

/** A ledger row as the panel draws it. */
export interface Row { k: string; v: string; tone: string }
const rowsOf = (rows: LedgerRow[] | undefined): Row[] => (rows ?? []).map((r) => ({ k: t(r.k), v: ledgerValue(r), tone: r.tone ?? '' }));

/** One Neon Glass panel of the opening's sheets: who, a status word, then what it says. */
interface SheetPanel {
  role: GlassRole;
  from: string;
  status: string;
  /** The status dot's colour: the role's, or white for an unknown caller. */
  dot: string;
  title: string;
  sub: string;
  /** A small label over quoted lines (the radio voice). */
  label: string;
  lines: string[];
  /** A private channel's bearing in degrees (Sam's is always the same), or null. */
  rx: number | null;
  /** ADA-1, the ship's Warden core, is speaking. */
  core?: boolean;
  /** The hail header (14 December 2026): its tone, the kicker over the speaker, and the word at its right (hostile only). */
  tone: HailTone;
  kicker: string;
  flag: string;
}

/** Which of the four hail cards a panel is: it sets the kicker and the mark at the header's right, never the frame. */
export type HailTone = 'hostile' | 'private' | 'warden' | 'neutral';

/**
 * The header of a hail card (the owner's mockups, 14 December 2026): a mono kicker (INCOMING HAIL, PRIVATE HAIL, WARDEN CORE
 * ONLINE), and at the right a dull amber word when someone means harm, a lock on a private channel, else a teal pip.
 */
export function hailHead(role: GlassRole, status: string, rx: number | null, caller: string): { tone: HailTone; kicker: string; flag: string } {
  if (role === 'red') return { tone: 'hostile', kicker: t('Incoming hail'), flag: status || t('Hostile') };
  if (rx != null || /^private$/i.test(status)) return { tone: 'private', kicker: t('Private hail'), flag: '' };
  if (caller === 'core' || caller === 'sentinel') return { tone: 'warden', kicker: status || t('Ship’s computer'), flag: '' };
  return { tone: 'neutral', kicker: status || t('Incoming hail'), flag: '' };
}

/** The speaker under the kicker: the name, then what they are (the rest of `from`, first letter raised). */
function speakerOf(from: string, fallback = ''): { name: string; role: string } {
  const [name = '', ...what] = from.split(' · ');
  const role = what.join(' · ') || fallback;
  return { name, role: role.charAt(0).toUpperCase() + role.slice(1) };
}

/** The opening's sheets (docs/DESIGN-GUIDELINES.md): a main panel, maybe a second one beside it, and an optional document. */
export interface SheetView {
  /**
   * Which of the card templates draws it (docs/DESIGN-GUIDELINES.md, one voice at a time): `sheet` is an opening sheet as
   * designed (A–J), `channel` a person speaking (face, name and role over their words), `decision` a situation to answer
   * (title and one line of context). Both templates give every answer one consequence line and at most two chips.
   */
  tpl: 'sheet' | 'channel' | 'decision';
  main: SheetPanel & { hero: [string, string] | null; rows: Row[]; note: string; letter: { head: Array<[string, string]>; sign: string } | null;
    /** The speaker: name and what they are, from `from`. */
    who: { name: string; role: string } | null;
    /** What she has said so far, on a panel whose talk goes on (sim/comms.ts CardDef.talk). */
    talk: string[] };
  /** An ambush: a draining bar under the header (the world is slowed, not stopped). */
  timer: boolean;
  side: SheetPanel | null;
  /** The document behind the card: the row that opens it (after `at` rows, or as a numbered row), and what it shows. */
  doc: { open: string; at: number; row: boolean; kick: string; title: string; sub: string; rows: Row[]; note: string[]; label: string } | null;
}

function sheetView(d: Open['def'], o: Open): SheetView {
  const role = d.glass ?? 'cyan';
  const lines = o.text.split('\n').map((l) => l.trim()).filter(Boolean);
  const side = d.side;
  const status = d.status ? t(d.status) : '';
  return {
    tpl: 'sheet', timer: false,
    main: {
      ...hailHead(role, status, d.rx ?? null, d.caller),
      who: speakerOf(t(d.from)), role, from: t(d.from), status, dot: d.status === 'Unknown' ? 'white' : role, core: d.caller === 'core',
      title: d.notitle || d.hero ? '' : t(d.title), sub: d.quote ? '' : lines.join(' '), label: '', lines: d.quote ? lines : [],
      hero: d.hero ? [t(d.hero[0]), t(d.hero[1])] : null, rows: rowsOf(o.ledger), note: d.note ? t(d.note) : '', rx: d.rx ?? null,
      letter: d.letter ? { head: d.letter.head.map(([k, v]) => [t(k), t(v)] as [string, string]), sign: d.letter.sign ? t(d.letter.sign) : '' } : null,
      talk: (d.talk ?? []).map((l) => t(l)),
    },
    side: side ? {
      tone: side.glass === 'red' ? 'hostile' : 'neutral', kicker: t(side.from), flag: side.status ? t(side.status) : '',
      role: side.glass ?? 'cyan', from: t(side.from), status: side.status ? t(side.status) : '', dot: side.glass ?? 'cyan',
      title: side.title ? t(side.title) : '', sub: side.sub ? t(side.sub) : '', label: side.label ? t(side.label) : '', lines: side.lines.map((l) => t(l)), rx: null,
    } : null,
    doc: d.doc ? {
      open: t(d.doc.open), at: d.doc.at ?? (o.ledger?.length ?? 0), row: !!d.doc.row, kick: t(d.doc.kick), title: t(d.doc.title),
      sub: d.doc.sub ? t(d.doc.sub) : '', rows: rowsOf(o.doc), label: d.doc.label ? t(d.doc.label) : '',
      note: (d.doc.note ? t(d.doc.note) : '').split('\n').map((l) => l.trim()).filter(Boolean),
    } : null,
  };
}

/**
 * Every other card in one of two templates (docs/DESIGN-GUIDELINES.md): a channel when a person with a face is speaking,
 * a decision otherwise. Red when someone means harm; the read (strength, intent) is two rows, never prose.
 */
function templateView(d: Open['def'], o: Open, place: string): SheetView {
  const hostile = HOSTILE.has(d.kind) || d.caller === 'calloway' || o.slow > 0;
  const role: GlassRole = hostile ? 'red' : 'cyan';
  const art = artOf(d);
  const channel = !!(art.portrait || d.face);
  const lines = o.text.split('\n').map((l) => l.trim()).filter(Boolean);
  const r = o.read;
  const read: Row[] = [
    ...(d.ships?.length ? [{ k: t('Strength'), v: t('Them {a} · You {b}', { a: r.them.toFixed(0), b: r.you.toFixed(0) }), tone: r.them > r.you ? 'bad' : '' }] : []),
    ...(d.truths?.length ? [{ k: t('Intent'), v: t(r.intent), tone: '' }] : []),
  ];
  const status = t(d.status ?? (o.slow > 0 ? 'Ambush · act now' : hostile ? 'Hostile' : KIND_WORD[d.kind] ?? d.kind));
  return {
    tpl: channel ? 'channel' : 'decision', timer: o.slow > 0,
    main: {
      ...hailHead(role, status, null, d.caller),
      role, status, dot: role, label: '', rx: null, hero: null, letter: null, note: o.more.join(' '),
      from: t(d.from),
      who: speakerOf(t(d.from), place),
      title: t(d.title),
      sub: '',
      lines,
      rows: [...rowsOf(o.ledger), ...read],
      talk: (d.talk ?? []).map((l) => t(l)),
    },
    side: null, doc: null,
  };
}

/** What the registry notice draws (opening chapter sheet H, after the approved mock-up). */
export interface RegView {
  head: string; sub: string; tag: string;
  /** The verified previous hull ID (struck through), or '' to leave it out; and the new name. */
  from: string; to: string;
  /** The reveal copy under the name. */
  copy: string[];
  active: string;
  /** A voice on the radio by the action (Sam's closing line), or null. */
  voice: { label: string; line: string } | null;
  rows: Array<{ k: string; v: string; to: string }>;
  repaint: [string, string];
  before: string; after: string; now: string;
  button: string; foot: string;
}

function regView(d: Open['def'], o: Open): RegView {
  const [head = '', sub = ''] = d.from.split(' · ');
  const [from = '', to = ''] = d.title.split(' → ');
  return {
    head: t(head), sub: sub ? t(sub) : '', tag: d.status ? t(d.status) : '', from, to, active: o.text,
    copy: (d.copy ?? []).map((l) => t(l)),
    voice: d.side?.lines[0] ? { label: t(d.side.label ?? d.side.from), line: t(d.side.lines[0]) } : null,
    // a row with an arrow in it is a change: what it was, then what it is
    rows: (o.ledger ?? []).map((r) => { const [v = '', after = ''] = ledgerValue(r).split(' → '); return { k: t(r.k), v, to: after }; }),
    repaint: [t(d.repaint?.[0] ?? ''), t(d.repaint?.[1] ?? '')],
    before: t('Original livery'), after: t('Current livery'), now: t('Current livery'),
    button: t(d.choices[0]?.label ?? ''), foot: t('Local identity updated · Registration not restored'),
  };
}

/** The game's own mark (the title's `.st-mark`): its lower segment stands apart. */
function mark(cls: string): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 40 34');
  svg.setAttribute('class', cls);
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', 'M0 0H15L20 9L25 0H40L30.88 15.5H9.12Z M10.29 17.5H29.71L20 34Z');
  svg.append(path);
  return svg;
}
/** The hail card's small marks, drawn inline so they take the text's colour: a lock, the play mark, a chevron. */
const ICONS = {
  lock: '<svg viewBox="0 0 20 24"><rect x="2.5" y="10" width="15" height="12" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M6 10V6.5a4 4 0 0 1 8 0V10" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="10" cy="15.2" r="1.5" fill="currentColor"/><path d="M10 16.2v2.6" stroke="currentColor" stroke-width="1.4"/></svg>',
  play: '<svg viewBox="0 0 10 12"><path d="M0 0L10 6L0 12Z" fill="currentColor"/></svg>',
  chev: '<svg viewBox="0 0 10 16"><path d="M2 2l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};
function icon(kind: keyof typeof ICONS): HTMLElement {
  const i = h('i', `ns-i ns-${kind}`);
  i.setAttribute('aria-hidden', 'true');
  i.innerHTML = ICONS[kind];
  return i;
}

/** The footer under the answers: Enter confirms; an answer that cannot be undone is held. A touch screen needs no keys. */
function footFor(el: HTMLElement | undefined): string {
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  if (el?.classList.contains('end')) return t(touch ? 'Hold to confirm' : 'Hold Enter to confirm');
  return touch ? '' : t('Enter to confirm');
}

const wave = () => { const i = h('i', 'tx-wave'); i.setAttribute('aria-hidden', 'true'); return i; };

/** A card on the table, as the panel draws it. */
export function cardView(o: Open, place = ''): CommsView {
  const d = o.def, r = o.read;
  return {
    kick: t(o.slow > 0 ? 'Ambush · act now' : KIND_WORD[d.kind] ?? d.kind),
    title: t(d.title),
    sub: t(d.from),
    colour: CALLER_CSS[d.caller],
    alert: HOSTILE.has(d.kind) || o.slow > 0,
    gist: glanceLine(gistOf(d, o.text), t(d.title), o.text),
    ledger: rowsOf(o.ledger),
    reg: d.layout === 'registry' ? regView(d, o) : null,
    sheet: d.layout === 'registry' ? null : d.glass ? sheetView(d, o) : templateView(d, o, place),
    text: o.text,
    more: o.more.join(' '),
    // the read: strength as two bars, and the one line that matters (the
    // choices' odds already carry how far it can be trusted)
    // only when there is something to read: hulls to weigh up, or a story that could be a lie
    read: d.ships?.length || d.truths?.length ? { them: r.them, you: r.you, bars: !!d.ships?.length, rows: d.truths?.length ? [[t('Intent'), t(r.intent)]] : [] } : null,
    choices: o.choices.map((c) => ({
      label: t(c.label), hint: c.hint ? t(c.hint) : '', lines: [], ok: c.ok, needs: c.needs.map((n) => t(n)), gains: c.gains, tone: c.tone,
      risk: c.risk ? t(c.risk) : '', end: c.end, tag: c.tag ? t(c.tag) : '',
      tags: [...c.cost, ...(c.chance !== null && !c.risk ? [oddsWord(c.chance)] : [])],
    })),
    face: d.face ? faceSvg(d.face, CALLER_CSS[d.caller], d.scars ?? 0) : null,
    art: artOf(d),
  };
}

const fmt = num;

/** The arcade's capital-ship hail: engage or evade. */
export function hailView(c: Contact): CommsView {
  const evade: CommsChoice = c.canEvade
    ? { label: t('Evade'), hint: t('You escape this time, but not every time.'), lines: [], gains: ['No bounty available', t('Next in {n}s', { n: c.evadeGap })], tags: [], ok: true, needs: [] }
    : { label: t('Evade'), hint: t('Break away.'), lines: [], gains: [], tags: [], ok: false, needs: [t(c.faction === 'voice' ? 'You can’t outrun a factory' : 'Not now: you dodged the last one')] };
  return {
    kick: t('Alarm'), title: t(c.name), sub: `${t('{f} capital ship', { f: t(FACTION_NAME[c.faction] ?? c.faction) })} · ${t('on intercept')}`, colour: NEON_CSS[c.faction], alert: true,
    gist: t('A capital ship is on intercept'),
    ledger: [],
    reg: null,
    // the same hail card as the story's: a hostile decision
    sheet: {
      tpl: 'decision', timer: false, side: null, doc: null,
      main: {
        tone: 'hostile', kicker: t('Incoming hail'), flag: t('Hostile'), role: 'red', status: '', dot: 'red', from: t(c.name),
        who: { name: t(c.name), role: t('{f} capital ship', { f: t(FACTION_NAME[c.faction] ?? c.faction) }) },
        title: t('She’s on intercept.'), sub: '', lines: [t('She fights back with her escort. The area clears for the duel.')],
        label: '', rx: null, hero: null, rows: [], note: '', letter: null, talk: [],
      },
    },
    arcade: true,
    text: t('She fights back with her escort · the area clears for the duel.'),
    more: '',
    read: null,
    face: null,
    art: { ...NO_ART, emblem: c.faction },
    choices: [
      { label: t('Engage'), hint: t('Fight her. Her wreck can yield an upgrade, tech, hull repairs, Cyrite and a power-up.'), lines: [], gains: ['Fight', t('+{n} score', { n: fmt(c.bounty) }), 'Refit'], tags: [], ok: true, needs: [] },
      evade,
    ],
  };
}

const THREAT = /^(Fight|Hostiles|Run the blockade|Calloway fights|Calloway chases|Calloway closer|Net spreads|Wanted ↑)$/;
/** A chip's colour: red for trouble, amber for what it takes (like a cost), teal for what you get. */
const gainClass = (g: string) => (THREAT.test(g) ? 'g-threat' : /^−/.test(g) ? 'g-loss' : 'g-gain');

/** A gain that only says the answer again ("Fight her", then "Calloway fights") is no news. */
const echoes = (gain: string, label: string): boolean => plain(t(gain)) === plain(label) || (gain === 'Calloway fights' && /^Fight\b/.test(label));

/** A template answer's chips, two at most: what it takes, then what it brings (trouble first); or what it still needs. */
export function chipsOf(c: CommsChoice): Array<[string, string]> {
  if (!c.ok) return c.needs.slice(0, 1).map((n) => [n, 'warn']);
  const costs = c.tags.filter((x) => /^−/.test(x)).map((x): [string, string] => [x, 'warn']);
  const gains = c.gains.filter((g) => !echoes(g, c.label))
    .map((g): [string, string] => [t(g), /^(Fight|Hostiles)$/.test(g) ? 'warn' : gainClass(g) === 'g-threat' ? 'bad' : gainClass(g) === 'g-loss' ? 'warn' : ''])
    .sort((a, b) => (b[1] === 'bad' ? 1 : 0) - (a[1] === 'bad' ? 1 : 0));
  return [...costs, ...gains].slice(0, 2);
}

/** A template answer's one consequence line: its sentence, and the odds (or the kind of risk) after it. */
export function consequenceOf(c: CommsChoice): string {
  const odds = c.risk || c.tags.find((x) => !/^−/.test(x)) || '';
  return [c.hint, c.ok ? odds : ''].filter(Boolean).join(' · ');
}

/** How long a closed card fades before it is gone. */
const FADE_MS = 150;

/**
 * A card taller than the window it sits in (a laptop with the Dock or a bookmarks bar taking the height, a short browser window)
 * keeps its answers on screen: its words, the letter or the speaker's lines, scroll inside the card instead of the card running
 * off the bottom. Measured, not guessed, because the header, the picture and the answers vary from card to card.
 */
function fitSheet(): void {
  const sheet = $('comms');
  if (sheet.hidden || !sheet.classList.contains('ns')) return;
  const wrap = $('cm-ng');
  const body = wrap.querySelector<HTMLElement>('.ns-main .ns-letter, .ns-main .ns-q');
  if (!body) return;
  body.style.maxHeight = '';
  body.classList.remove('ns-fit', 'ns-end');
  const cs = getComputedStyle(sheet);
  const room = sheet.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const tall = Math.max(0, ...[...wrap.children].map((c) => Math.max((c as HTMLElement).offsetHeight, c.scrollHeight)));
  const over = tall - room;
  if (over <= 0) return;
  body.style.maxHeight = `${Math.max(96, body.offsetHeight - over - 4)}px`;
  body.classList.add('ns-fit');
  // the last line fades while there is more to read below it
  const end = () => body.classList.toggle('ns-end', body.scrollTop + body.clientHeight >= body.scrollHeight - 2);
  body.onscroll = end;
  end();
}
if (typeof window !== 'undefined') window.addEventListener('resize', () => requestAnimationFrame(fitSheet));

export class CommsPanel {
  private off: (() => void) | null = null;
  private opened = 0;
  /** When the panel last closed: a card that follows at once arrives in a window that is already open. */
  private closedAt = -1e9;
  private sel = 0;
  private view: CommsView | null = null;
  private onAnswer: ((i: number) => void) | null = null;

  /** Open and answerable: a card that is only fading out is already closed, so the next one may come. */
  get open(): boolean {
    const el = $('comms');
    return !el.hidden && !el.classList.contains('out');
  }

  show(view: CommsView, onAnswer: (i: number) => void): void {
    const again = performance.now() - this.closedAt < 400;
    this.close();
    this.unfade();
    // (the same talk going on is no new message: the words change on the panel, and nothing rings)
    if (again && view.sheet?.main.talk.length) settle($('comms')); else arrive($('comms'), again);
    this.view = view;
    this.onAnswer = onAnswer;
    this.opened = performance.now();
    this.sel = Math.max(0, view.choices.findIndex((c) => c.ok));
    $('comms').classList.toggle('reg', !!view.reg);
    $('comms').classList.toggle('ns', !!view.sheet);
    if (view.sheet) { this.showSheet(view, view.sheet); return this.name(view); }
    // the registry notice (sheet H): its own panel and one action
    if (view.reg) this.drawReg(view.reg);
    $('comms').classList.remove('alert');
    $('comms').hidden = false;
    this.name(view);
    this.off = keys((e) => {
      if (e.code === 'Digit1' || e.code === 'Numpad1' || e.code === 'Enter' || e.code === 'NumpadEnter') return this.pick(0), true;
      return e.code === 'Space' || e.code === 'Tab';
    });
  }

  /**
   * The opening's sheets (opening chapter mockups v10, docs/DESIGN-GUIDELINES.md): Neon Glass panels in their role colour,
   * numbered actions, and a document behind the card that opens on request and closes back to it. The arrows (a pad's
   * stick) walk every action, the document's row among them; the number keys answer; Escape closes the document.
   */
  private showSheet(view: CommsView, sv: SheetView): void {
    $('comms').classList.remove('alert');
    this.docOpen = false;
    this.drawSheet(view, sv);
    $('comms').hidden = false;
    this.off = keys((e) => {
      if (this.docOpen) {
        if (['Escape', 'Backspace', 'Enter', 'NumpadEnter', 'Space'].includes(e.code)) return this.setDoc(view, sv, false), true;
        return e.code === 'Tab';
      }
      const n = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'].indexOf(e.code);
      const np = ['Numpad1', 'Numpad2', 'Numpad3', 'Numpad4', 'Numpad5', 'Numpad6'].indexOf(e.code);
      const k = Math.max(n, np);
      if (k >= 0) { const item = this.items.find((x) => x.n === k + 1); if (item) item.act(); return true; }
      if (e.code === 'ArrowUp' || e.code === 'ArrowLeft') return this.moveItem(-1), true;
      if (e.code === 'ArrowDown' || e.code === 'ArrowRight') return this.moveItem(1), true;
      if (e.code === 'Enter' || e.code === 'NumpadEnter') return this.items[this.sel]?.act(), true;
      // the arcade hail's old keys: F engages, E evades
      if (view.arcade && e.code === 'KeyF') return this.pick(0), true;
      if (view.arcade && e.code === 'KeyE') return this.pick(1), true;
      return e.code === 'Space' || e.code === 'Tab';
    }, ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
  }

  /**
   * The dialog's name for a screen reader: what kind of call it is, as the header says it (Private hail, Ship’s computer), and
   * its title. A fixed "Incoming hail" called a friend's radio and the opening's sheets a hail too.
   */
  private name(view: CommsView): void {
    const el = $('comms');
    const kind = el.querySelector('.ns-k')?.textContent?.trim() ?? '';
    const label = [kind, view.title].filter((x, i, all) => x && all.indexOf(x) === i).join(' · ');
    el.setAttribute('aria-label', label || t('Incoming hail'));
  }

  /** Every action on the sheet, in reading order: what Enter, the arrows and the number keys reach. */
  private items: Array<{ el: HTMLElement; act: () => void; n: number }> = [];
  private docOpen = false;
  /** Phones: the short card's "More" has been tapped, so every answer and the facts show. */
  private moreOpen = false;

  private moveItem(d: number): void {
    const n = this.items.length;
    if (!n) return;
    this.select((this.sel + d + n) % n);
  }

  /** Mark one action as selected, and say in the footer how to confirm it (an answer that ends the run is held). */
  private select(i: number): void {
    this.sel = i;
    this.items.forEach((x, k) => x.el.classList.toggle('sel', k === i));
    const foot = $('cm-ng').querySelector<HTMLElement>('.ns-foot');
    if (foot) foot.textContent = footFor(this.items[i]?.el);
  }

  private setDoc(view: CommsView, sv: SheetView, on: boolean): void {
    this.docOpen = on;
    // the same message, redrawn: nothing arrives again
    settle($('comms'));
    this.drawSheet(view, sv);
  }

  private drawSheet(view: CommsView, sv: SheetView): void {
    this.items = [];
    const item = (el: HTMLElement, act: () => void, n = 0) => {
      (el as HTMLButtonElement).type = 'button';
      el.onclick = guarded(this.opened, act);
      el.onpointerdown = (e) => e.stopPropagation();
      this.items.push({ el, act, n });
      return el;
    };
    // the hail header: the kicker, and at its right the amber word (hostile), the lock (private) or a teal pip
    const head = (p: { tone: HailTone; kicker: string; flag: string }) =>
      h('header', `ns-h ${p.tone}`, '', h('span', 'ns-k', p.kicker),
        p.flag ? h('span', 'ns-flag', p.flag) : p.tone === 'private' ? icon('lock') : h('i', 'ns-pip'));
    const rows = (rs: Row[]) => rs.map((r) => h('div', `ns-r ${r.tone}`, '', h('span', 'k', r.k), h('b', 'v', r.v)));
    // the words: one paragraph to a line
    const quotes = (ls: string[]) => (ls.length ? h('div', 'ns-q', '', ...ls.map((l) => h('p', '', l))) : null);
    const d = sv.doc;
    if (this.docOpen && d) {
      // the document, in place of the card: read only, and one way back
      const x = item(h('button', 'ng-n ns-x sel', '', h('span', 'ns-xi', '✕'), h('span', '', t('Close'))), () => this.setDoc(view, sv, false));
      this.sel = 0;
      $('cm-ng').replaceChildren(h('div', 'ns-stack', '', h('section', 'ng cyan ns-p ns-doc', '',
        head({ tone: 'neutral', kicker: d.kick, flag: '' }),
        h('h2', 'ns-t', d.title), d.sub ? h('p', 'ns-sub', d.sub) : null,
        h('div', 'ns-rows', '', ...rows(d.rows)),
        ...(d.label
          ? [h('p', 'ns-label', d.label), quotes(d.note)]
          : d.note.map((l) => h('p', 'ns-note', l))),
        h('div', 'ns-acts', '', x))));
      $('cm-ng').dataset.lay = 'doc';
      return;
    }
    const m = sv.main;
    const sd = sv.side;
    const opener = d ? item(h('button', `ng-n ${d.row ? 'ns-c' : 'ns-open'}${m.role === 'cyan' ? '' : ` ${m.role}`}`, '',
      d.row ? h('kbd', '', String(view.choices.length + 1)) : null, h('span', 'ns-l', d.open), d.row ? null : h('b', '', '→')),
    () => this.setDoc(view, sv, true), d.row ? view.choices.length + 1 : 0) : null;
    const main = rows(m.rows);
    if (opener && !d!.row) main.splice(Math.min(d!.at, main.length), 0, opener);
    // the answers first in the reading order, the document's row after them; the first answer is where the selection starts
    const tpl = sv.tpl !== 'sheet';
    // one primary (the first answer that can be taken and cannot be undone), the rest secondary plates (pop-up guidelines v0.1)
    const first = view.choices.findIndex((c) => c.ok && !c.end);
    const plate = (c: CommsChoice, i: number, under: HTMLElement[], tags: string[]) => {
      const kind = !c.ok ? 'off' : c.end ? 'end' : i === first ? 'primary' : 'secondary';
      const tagEl = c.ok ? tags.map((x, k) => h('i', `ns-tag${c.end && k === 0 ? ' end' : ''}`, x)) : (c.needs[0] ? [h('i', 'ns-tag need', c.needs[0])] : []);
      // the key, then the label (a play mark before it while selected) over its consequence, the chips, a chevron
      const b = item(h('button', `ns-c ${kind}`, '', h('kbd', '', String(i + 1)), icon('play'),
        h('span', 'ns-cb', '', h('span', 'ns-l', c.label), ...under, tagEl.length ? h('span', 'ns-tags', '', ...tagEl) : null), icon('chev')),
      c.end ? () => this.hold(b, i) : () => this.pick(i), i + 1);
      b.setAttribute('aria-disabled', String(!c.ok));
      if (c.end) b.onpointerdown = (e) => { e.stopPropagation(); this.hold(b, i); };
      if (c.end) b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); };
      return b;
    };
    // Phones on their side get the short card: the question, up to three answers that can be taken, and a More plate for the rest
    // (the answers you cannot take, the facts and the note). The opening sheets are drawn as designed and never collapse.
    const small = tpl && !this.moreOpen && matchMedia('(max-height: 520px)').matches;
    const takeable = view.choices.map((_, i) => i).filter((i) => view.choices[i]!.ok);
    const shown = small ? new Set((takeable.length ? takeable : view.choices.map((_, i) => i)).slice(0, 3)) : null;
    const folded = small && (shown!.size < view.choices.length || m.rows.length > 0 || !!m.note);
    if (folded) main.splice(0, main.length, ...(opener && !d!.row ? [opener] : []));
    const acts = view.choices.flatMap((c, i) => (shown && !shown.has(i) ? [] : [i])).map((i) => {
      const c = view.choices[i]!;
      if (tpl) {
        // a template's answer: the label, one consequence line, and at most two chips at the right
        const line = consequenceOf(c), chips = chipsOf(c);
        return plate(c, i, line ? [h('span', 'ns-hint', line)] : [], chips.map(([x]) => x).slice(0, c.ok ? 2 : 1));
      }
      // a sheet's answer says its outcome in its line; the tag is for the log
      return plate(c, i, c.hint ? [h('span', 'ns-hint', c.hint)] : [], []);
    });
    if (folded) {
      acts.push(item(h('button', 'ns-c secondary more', '', h('kbd', '', '+'), h('span', 'ns-cb', '', h('span', 'ns-l', t('More')), h('span', 'ns-hint', t('Other answers and the facts')))),
        () => { this.moreOpen = true; settle($('comms')); this.drawSheet(view, sv); }, 0));
    }
    // the footer, at the right: how to confirm the selected answer
    const keyRow = view.choices.length ? h('p', 'ns-foot') : null;

    // a channel's speaker: their face (a painted portrait, else the drawn one), name and role
    const pslot = view.art.portrait;
    const pic = pslot ? (view.art.scarred && artImg(pslot[0], `${pslot[1]}-scarred`, 'ns-face')) || artImg(pslot[0], pslot[1], 'ns-face') : null;
    // a template card shows the speaker's face; the story's own sheets go without, as the mockups do
    const face = tpl ? pic ?? (view.face ? h('span', 'ns-face drawn') : null) : null;
    if (face && !pic) face.innerHTML = view.face!;
    const who = m.who ? h('div', `ns-who${face ? '' : ' bare'}`, '', face, h('div', '', '', h('b', '', m.who.name), m.who.role ? h('span', '', m.who.role) : null)) : null;
    const timer = sv.timer ? h('div', 'ns-timer', '', h('i')) : null;
    // the speaker, then a rule: the header block, set apart from the words
    const top = h('div', 'ns-top', '', head(m), timer, who);
    // a plain one-answer message (a person handing something over): the compact card with the amber selection
    const hand = !tpl && m.role === 'cyan' && view.choices.length === 1 && !m.hero && !m.rows.length && m.rx == null && !d;
    const panel = h('section', `ng ${m.role} ns-p ns-main ns-${m.tone}${tpl ? ` ns-${sv.tpl}` : ''}${hand ? ' ns-hand' : ''}`, '',
      top,
      m.hero ? h('div', 'ns-hero', '', h('b', '', m.hero[0]), h('span', '', m.hero[1])) : null,
      m.title ? h('h2', 'ns-t', m.title) : null,
      m.sub ? h('p', tpl ? 'ns-sub ns-ctx' : 'ns-sub', m.sub) : null,
      // a written message: who it is for and from, then the writer's own paragraphs and sign-off
      ...(m.letter ? [
        // who handed it over, in one line at the top of the same card (never a second card beneath)
        // Ada's memories show their still as a wide strip on desktop (hidden on phones and short screens)
        view.art.memory && !matchMedia('(max-height: 640px), (max-width: 1099px)').matches ? ((img) => img ? h('figure', 'ns-memory', '', img) : null)(artImg('memory', view.art.memory, 'ns-memory-img')) : null,
        sd ? h('p', 'ns-lead', '', h('b', '', sd.from), document.createTextNode(sd.lines.join(' '))) : null,
        m.letter.head.length ? h('dl', 'ns-mail', '', ...m.letter.head.map(([k, v]) => h('div', '', '', h('dt', '', k), h('dd', '', v)))) : null,
        h('div', 'ns-letter', '', ...m.lines.map((l) => h('p', '', l)), m.letter.sign ? h('p', 'ns-sign', m.letter.sign) : null),
      ] : [
        m.talk.length ? h('div', 'ns-talk', '', ...m.talk.map((l) => h('p', '', '', h('b', '', t('You')), document.createTextNode(l)))) : null,
        quotes(m.lines)]),
      main.length ? h('div', 'ns-rows', '', ...main) : null,
      m.note && !folded ? h('p', 'ns-note', m.note) : null,
      h('div', 'ns-acts', '', ...acts, ...(opener && d!.row ? [opener] : [])), keyRow);
    const side = sd && !m.letter ? h('section', `ng ${sd.role} ns-p ns-side`, '', head(sd),
      sd.title ? h('h2', 'ns-t', sd.title) : null, sd.sub ? h('p', 'ns-sub', sd.sub) : null,
      sd.label ? h('p', 'ns-label', sd.label) : null, quotes(sd.lines)) : null;
    // a voice on the radio sits beside the card, to its left; a status line sits under it
    const lay = sd && !m.letter ? (sd.title ? 'row' : 'col') : tpl ? 'col' : 'one';
    $('cm-ng').dataset.lay = lay;
    // a card that opens at a place shows the place beside it, as tall as the card; phones on their side and upright phones go without it
    const scene = lay !== 'row' && (view.art.scene || view.art.relay) && !matchMedia('(max-height: 640px), (max-width: 1099px)').matches ? (view.art.relay && artImg('relay', view.art.relay, 'ns-scene-img')) || (view.art.scene ? artImg('job', view.art.scene, 'ns-scene-img') : null) : null;
    $('cm-ng').replaceChildren(...(lay === 'row' ? [side!, panel] : [h('div', `ns-stack${scene ? ' scened' : ''}`, '', panel, side, scene ? h('figure', 'ns-scene', '', scene) : null)]));
    // the arrows walk the actions in reading order; the selection starts on the first answer
    this.items.sort((a, b) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    this.select(Math.max(0, this.items.findIndex((x) => x.n === 1)));
    // once it is on screen (and again when the fonts arrive), fit it to the window
    requestAnimationFrame(fitSheet);
    void document.fonts?.ready.then(() => requestAnimationFrame(fitSheet));
  }

  /**
   * The registry update (sheet H): owner lock lifted, the old hull ID struck through and the new name, the ship in its new
   * paint, the repaint's before and after at one scale, the warning and one action. The reveal settles in under a second
   * (none with reduced motion); the identity is already committed by the answer's flags, not by the animation.
   */
  private drawReg(r: RegView): void {
    const pic = (id: string, cls: string) => artImg('fleet', id, cls);
    const thumb = (id: string, label: string, now: boolean) => h('figure', `ng-n rg-th${now ? ' ochre' : ''}`, '', pic(id, 'rg-thimg'), h('figcaption', '', label));
    const go = h('button', 'ng-n ochre rg-go sel', '', h('kbd', '', '01'), h('span', '', r.button), h('i', 'rg-arrow', '→')) as HTMLButtonElement;
    go.type = 'button';
    go.onclick = guarded(this.opened, () => this.pick(0));
    go.onpointerdown = (e) => e.stopPropagation();
    const [w1 = '', w2 = ''] = r.repaint[1].split(/(?<=\.)\s+/);
    $('cm-reg').replaceChildren(
      h('header', 'rg-h', '', h('div', 'rg-org', '', h('b', '', '', wave(), h('span', '', r.head)), h('span', '', r.sub)), bars(), h('span', 'rg-tag', r.tag)),
      h('div', 'rg-main', '',
        h('div', 'rg-left', '',
          r.from ? h('p', 'rg-old', '', h('s', '', r.from), h('i', '', '→')) : null,
          h('h2', 'rg-name', '', mark('rg-mark'), h('span', '', r.to)),
          ...r.copy.map((l) => h('p', 'rg-copy', l)),
          h('p', 'rg-active', r.active),
          h('dl', 'rg-rows', '', ...r.rows.flatMap((x) => [h('dt', '', x.k), h('dd', x.to ? 'chg' : '', '', h('span', 'a', x.v), ...(x.to ? [h('i', '', '→'), h('span', 'b', x.to)] : []))])),
          h('h3', 'rg-rp', r.repaint[0]),
          h('div', 'rg-ths', '', thumb('wayward-registry-before', r.before, false), h('i', 'rg-tharrow', '→'), thumb('wayward-registry-after', r.after, true)),
        ),
        h('div', 'rg-right', '',
          h('figure', 'rg-ship', '', pic('wayward-registry', 'rg-hero'), h('figcaption', '', r.now)),
          h('div', 'rg-act', '', h('p', 'rg-warn', '', h('span', '', w1), h('span', '', w2)),
            r.voice ? h('div', 'rg-voice', '', h('p', 'ns-label', r.voice.label), h('div', 'ns-q', '', h('p', '', r.voice.line))) : null, go),
        ),
      ),
      h('footer', 'rg-foot', r.foot),
    );
  }

  /** The ambush's bar: the share of its time left (0 hides it). */
  timer(left: number): void {
    const ns = $('cm-ng').querySelector<HTMLElement>('.ns-timer i');
    if (ns) ns.style.width = `${Math.min(1, Math.max(0, left)) * 100}%`;
  }

  close(): void {
    if (this.open) this.closedAt = performance.now();
    this.docOpen = false;
    this.moreOpen = false;
    this.items = [];
    this.off?.();
    this.off = null;
    this.view = null;
    this.onAnswer = null;
    this.fade();
  }

  private fadeTimer = 0;

  /** Hide the sheet after a 150ms fade (at once with reduced motion); it takes no input meanwhile. */
  private fade(): void {
    const el = $('comms');
    clearTimeout(this.fadeTimer);
    if (el.hidden) return;
    if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) { el.hidden = true; return; }
    el.classList.add('out');
    this.fadeTimer = window.setTimeout(() => { el.hidden = true; el.classList.remove('out'); }, FADE_MS);
  }

  /** A new card arrives while the last is still fading: it takes the sheet over. */
  private unfade(): void {
    clearTimeout(this.fadeTimer);
    $('comms').classList.remove('out');
  }

  padInput(p: PadEdges): void {
    if (!this.view || performance.now() - this.opened < GUARD) return;
    if (this.view.sheet) {
      if (this.docOpen) { if (p.a || p.b) this.setDoc(this.view, this.view.sheet, false); return; }
      if (p.up || p.left) this.moveItem(-1);
      else if (p.down || p.right) this.moveItem(1);
      else if (p.a) this.items[this.sel]?.act();
      else if (p.b && this.view.arcade) this.pick(1);
      return;
    }
    // the registry notice: one action
    if (p.a) this.pick(0);
  }

  /** Hold-to-confirm for an answer that cannot be undone (0.8 s): the key or the press must stay down, and letting go cancels. */
  private holdEl: HTMLElement | null = null;
  private hold(b: HTMLElement, at: number): void {
    if (this.holdEl === b) return;
    const i = this.items.findIndex((x) => x.el === b);
    if (i < 0 || b.getAttribute('aria-disabled') === 'true') return;
    this.holdEl = b;
    this.select(i);
    b.classList.add('holding');
    const stop = () => {
      window.clearTimeout(timer);
      window.removeEventListener('keyup', up, true);
      window.removeEventListener('pointerup', stop, true);
      window.removeEventListener('pointercancel', stop, true);
      b.removeEventListener('pointerleave', stop);
      b.classList.remove('holding');
      this.holdEl = null;
    };
    const up = (e: KeyboardEvent) => { if (/^(Digit|Numpad)\d$|^(Numpad)?Enter$/.test(e.code)) stop(); };
    const timer = window.setTimeout(() => { stop(); this.pick(at); }, 800);
    window.addEventListener('keyup', up, true);
    window.addEventListener('pointerup', stop, true);
    window.addEventListener('pointercancel', stop, true);
    b.addEventListener('pointerleave', stop);
  }

  private pick(i: number): void {
    const v = this.view, c = v?.choices[i];
    if (!c) return;
    this.sel = i;
    if (!c.ok) return;
    const cb = this.onAnswer;
    this.close();
    cb?.(i);
  }
}
