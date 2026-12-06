import type { Contact } from '../sim/bosses';
import type { Caller, GlassRole, Open } from '../sim/comms';
import type { LedgerRow } from '../sim/contract';
import { NEON_CSS } from './colors';
import { artImg, artUrl } from './art';
import { CALLOWAY_ID, CONTACTS, HUB_REGION, PLACE_SCENES, memoryOf } from '../content/art';
import { BOARDS } from '../content/board';
import { faceSvg } from './face';
import { $, GUARD, guarded, h, keys, type PadEdges } from './dom';
import { INK } from './palette';
import { num, t } from '../i18n';
import { FACTION_NAME } from './hud';
import { arrive, arriving, bars, bearingLine, corePulse, settle, settleDigits } from './arrive';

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
}

/** Which pictures a call could show: a portrait, the caller's emblem, the first hull on the read. */
export interface ArtRef { /** The region whose relay is asking (a Sentinel handshake card: `relays/<region>`). */ relay?: string | null; /** Ada's memory (1 to 8) whose still tops this letter card. */ memory?: string | null; /** The place scene a card that opens at a place shows beside it (a `jobs` picture, content/art.ts PLACE_SCENES). */ scene?: string | null; portrait: ['captain' | 'contact', string] | null; emblem: string | null; ship: string | null; /** The hull drawn for this caller (`lancer-calloway`), tried before `ship`. */ owned?: string | null; scarred?: boolean }
const NO_ART: ArtRef = { portrait: null, emblem: null, ship: null };

/** The pictures a card could show, worked out from the card alone. */
export function artOf(d: Open['def']): ArtRef {
  const person = d.id.startsWith('captain:') ? d.id.slice(8) : d.caller === 'calloway' ? CALLOWAY_ID : null;
  const contact = d.id in CONTACTS ? CONTACTS[d.id] ?? d.id : null;
  const emblem = d.caller === 'calloway' ? 'office' : d.caller !== 'unknown' && d.caller !== 'captain' ? d.caller
    : /^The Voice/.test(d.from) ? 'voice' : /^The Thren/.test(d.from) ? 'thren' : null;
  const board = BOARDS.find((b) => b.cards.includes(d.id));
  return { relay: board ? HUB_REGION[board.stop] ?? null : null, memory: memoryOf(d.id), scene: PLACE_SCENES[d.id] ?? null, portrait: person ? ['captain', person] : contact ? ['contact', contact] : null, emblem, ship: d.ships?.[0]?.variant ?? null, owned: d.ships?.[0] ? `${d.ships[0].variant}-${d.caller}` : null, scarred: (d.scars ?? 0) > 0 };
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
  /** ADA-1, the ship's Warden core, is speaking: her core pulse where the signal bars would be. */
  core?: boolean;
}

/** The opening's sheets (docs/DESIGN-GUIDELINES.md): a main panel, maybe a second one beside it, and an optional document. */
export interface SheetView {
  /**
   * Which of the card templates draws it (docs/DESIGN-GUIDELINES.md, one voice at a time): `sheet` is an opening sheet as
   * designed (A–J), `channel` a person speaking (face, name and role over their words), `decision` a situation to answer
   * (title and one line of context). Both templates give every answer one consequence line and at most two chips.
   */
  tpl: 'sheet' | 'channel' | 'decision';
  main: SheetPanel & { facts: boolean; hero: [string, string] | null; rows: Row[]; note: string; letter: { head: Array<[string, string]>; sign: string } | null;
    /** The speaker on a channel: name and role, from `from`. */
    who: { name: string; role: string } | null };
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
  return {
    tpl: 'sheet', timer: false,
    main: {
      who: null, role, from: t(d.from), status: d.status ? t(d.status) : '', dot: d.status === 'Unknown' ? 'white' : role, core: d.caller === 'core',
      title: d.notitle || d.hero ? '' : t(d.title), sub: d.quote ? '' : lines.join(' '), label: '', lines: d.quote ? lines : [],
      facts: !!d.facts, hero: d.hero ? [t(d.hero[0]), t(d.hero[1])] : null, rows: rowsOf(o.ledger), note: d.note ? t(d.note) : '', rx: d.rx ?? null,
      letter: d.letter ? { head: d.letter.head.map(([k, v]) => [t(k), t(v)] as [string, string]), sign: d.letter.sign ? t(d.letter.sign) : '' } : null,
    },
    side: side ? {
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

/** Wrap a spoken line in quotes, unless it has them. */
const quoted = (l: string) => (/^[“"„‘']/.test(l) ? l : `“${l}”`);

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
  const [name = '', ...what] = t(d.from).split(' · ');
  const r = o.read;
  const read: Row[] = [
    ...(d.ships?.length ? [{ k: t('Strength'), v: t('Them {a} · You {b}', { a: r.them.toFixed(0), b: r.you.toFixed(0) }), tone: r.them > r.you ? 'bad' : '' }] : []),
    ...(d.truths?.length ? [{ k: t('Intent'), v: t(r.intent), tone: '' }] : []),
  ];
  const status = t(o.slow > 0 ? 'Ambush · act now' : hostile ? 'Hostile' : KIND_WORD[d.kind] ?? d.kind);
  return {
    tpl: channel ? 'channel' : 'decision', timer: o.slow > 0,
    main: {
      role, status, dot: role, label: '', rx: null, facts: false, hero: null, letter: null, note: o.more.join(' '),
      from: channel ? [t('Channel'), place].filter(Boolean).join(' · ') : t(d.from),
      who: channel ? { name, role: what.join(' · ') } : null,
      title: channel ? '' : t(d.title),
      sub: channel ? '' : lines.join(' '),
      lines: channel ? lines.map(quoted) : [],
      rows: [...rowsOf(o.ledger), ...read],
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
    : { label: t('Evade'), hint: t('Break away.'), lines: [], gains: [], tags: [], ok: false, needs: [t(c.faction === 'voice' ? 'You can’t outrun a foundry' : 'Not now: you dodged the last one')] };
  return {
    kick: t('Alarm'), title: t(c.name), sub: `${t('{f} capital ship', { f: t(FACTION_NAME[c.faction] ?? c.faction) })} · ${t('on intercept')}`, colour: NEON_CSS[c.faction], alert: true,
    gist: t('A capital ship is on intercept'),
    ledger: [],
    reg: null,
    sheet: null,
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

/** A template answer's chips, two at most: what it takes, then what it brings (trouble first); or what it still needs. */
export function chipsOf(c: CommsChoice): Array<[string, string]> {
  if (!c.ok) return c.needs.slice(0, 1).map((n) => [n, 'warn']);
  const costs = c.tags.filter((x) => /^−/.test(x)).map((x): [string, string] => [x, 'warn']);
  const gains = c.gains.filter((g) => plain(t(g)) !== plain(c.label))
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
    arrive($('comms'), again);
    this.view = view;
    this.onAnswer = onAnswer;
    this.opened = performance.now();
    this.sel = Math.max(0, view.choices.findIndex((c) => c.ok));
    $('comms').classList.toggle('reg', !!view.reg);
    $('comms').classList.toggle('ns', !!view.sheet);
    if (view.reg) this.drawReg(view.reg);
    if (view.sheet) return this.showSheet(view, view.sheet);
    $('comms').classList.toggle('alert', view.alert);
    $('cm-k').textContent = `${t('Incoming')} · ${view.kick}`;
    $('cm-t').textContent = view.title;
    // the caller: who, then what they are, from the line under the title
    const [who, ...what] = view.sub.split(' · ');
    $('cm-who').textContent = who ?? '';
    $('cm-s').textContent = what.join(' · ');
    $('cm-gist').textContent = view.gist;
    $('cm-gist').style.setProperty('--cc', view.colour);
    $('cm-text').textContent = view.text;
    $('cm-ledger').replaceChildren(...view.ledger.map((r) => h('li', r.tone, '', h('span', '', r.k), h('b', '', r.v))));
    $('cm-ledger').hidden = !view.ledger.length;
    $('comms').classList.toggle('ledgered', view.ledger.length > 0);
    // what the ship's state adds sits one tap behind the (i)
    this.info(false);
    $('cm-i').hidden = !view.more;
    $('cm-i').onclick = () => this.info();
    $('cm-i').onpointerdown = (e) => e.stopPropagation();
    $('cm-more').textContent = view.more;
    // a painted portrait where the build has one; else the drawn face; else the caller's emblem; else the plain sigil
    const [pslot, pid] = view.art.portrait ?? [null, ''];
    // a captain you have scarred may have a second portrait, `<id>-scarred`
    const portrait = pslot ? (view.art.scarred && artImg(pslot, `${pid}-scarred`, 'cm-pic')) || artImg(pslot, pid, 'cm-pic') : null;
    $('cm-face').hidden = !view.face && !portrait;
    $('cm-face').classList.toggle('art', !!portrait);
    if (portrait) $('cm-face').replaceChildren(portrait);
    else $('cm-face').innerHTML = view.face ?? '';
    $('cm-sigil').hidden = !$('cm-face').hidden;
    $('cm-sigil').style.setProperty('--cc', view.colour);
    const emblem = view.art.emblem ? artUrl('emblem', view.art.emblem) : null;
    $('cm-sigil').classList.toggle('emblem', !!emblem);
    if (emblem) $('cm-sigil').style.setProperty('--emblem', `url("${emblem}")`);
    else $('cm-sigil').style.removeProperty('--emblem');
    this.drawRead(view);
    $('cm-body').classList.toggle('solo', !view.read);
    this.timer(0);
    this.render();
    $('comms').hidden = false;
    this.off = keys((e) => {
      const n = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'].indexOf(e.code);
      const np = ['Numpad1', 'Numpad2', 'Numpad3', 'Numpad4', 'Numpad5', 'Numpad6'].indexOf(e.code);
      if (n >= 0 || np >= 0) return this.pick(Math.max(n, np)), true;
      if (e.code === 'ArrowUp' || e.code === 'ArrowLeft') return this.move(-1), true;
      if (e.code === 'ArrowDown' || e.code === 'ArrowRight') return this.move(1), true;
      if (e.code === 'Enter' || e.code === 'NumpadEnter') return this.pick(this.sel), true;
      // the arcade hail's old keys: F engages, E evades
      if (e.code === 'KeyI' && view.more) return this.info(), true;
      if (!view.read && e.code === 'KeyF') return this.pick(0), true;
      if (!view.read && e.code === 'KeyE') return this.pick(1), true;
      return e.code === 'Space' || e.code === 'Tab';
    }, ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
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
    // a private channel: the line toward where the call comes from, once, as it arrives
    const main = $('cm-ng').querySelector<HTMLElement>('.ns-main');
    if (sv.main.rx !== null && main && arriving($('comms'))) bearingLine($('cm-ng'), main, sv.main.rx);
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
      return e.code === 'Space' || e.code === 'Tab';
    }, ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
  }

  /** Every action on the sheet, in reading order: what Enter, the arrows and the number keys reach. */
  private items: Array<{ el: HTMLElement; act: () => void; n: number }> = [];
  private docOpen = false;
  /** Phones: the short card's "More" has been tapped, so every answer and the facts show. */
  private moreOpen = false;

  private moveItem(d: number): void {
    const n = this.items.length;
    if (!n) return;
    this.sel = (this.sel + d + n) % n;
    this.items.forEach((x, i) => x.el.classList.toggle('sel', i === this.sel));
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
    const head = (p: { from: string; status: string; dot: string; rx?: number | null; core?: boolean }, box = false) => {
      const deg = p.rx != null ? h('span', 'rx-deg') : null;
      const rx = t('RX {n}°', { n: String(p.rx).padStart(3, '0') });
      if (deg) { if (arriving($('comms'))) settleDigits(deg, rx); else deg.textContent = rx; }
      // the situation chip first (filled in the rim's colour), then who is speaking, then the signal bars
      return h('header', 'ns-h', '', p.status ? h('span', `ns-st ${box ? 'box' : `chip ${p.dot}`}`, p.status) : null, h('span', 'ns-from', p.from), deg, p.core ? corePulse() : bars());
    };
    const rows = (rs: Row[]) => rs.map((r) => h('div', `ns-r ${r.tone}`, '', h('span', 'k', r.k), h('b', 'v', r.v)));
    // the lines read as one block of text, no bar (the owner, 23 October 2026)
    const quotes = (ls: string[]) => (ls.length ? h('div', 'ns-q', '', h('p', '', ls.join(' '))) : null);
    const d = sv.doc;
    if (this.docOpen && d) {
      // the document, in place of the card: read only, and one way back
      const x = item(h('button', 'ng-n ns-x sel', '', h('span', 'ns-xi', '✕'), h('span', '', t('Close'))), () => this.setDoc(view, sv, false));
      this.sel = 0;
      $('cm-ng').replaceChildren(h('div', 'ns-stack', '', h('section', 'ng cyan ns-p ns-doc', '',
        head({ from: d.kick, status: t('Read only'), dot: 'cyan' }, true),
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
      const b = item(h('button', `ns-c ${kind}`, '', h('kbd', '', String(i + 1)),
        h('span', 'ns-cb', '', h('span', 'ns-l', c.label), ...under), tagEl.length ? h('span', 'ns-tags', '', ...tagEl) : null),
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
      return plate(c, i, c.hint ? [h('span', 'ns-hint', c.hint)] : [], c.tag ? [c.tag] : []);
    });
    if (folded) {
      acts.push(item(h('button', 'ns-c secondary more', '', h('kbd', '', '+'), h('span', 'ns-cb', '', h('span', 'ns-l', t('More')), h('span', 'ns-hint', t('Other answers and the facts')))),
        () => { this.moreOpen = true; settle($('comms')); this.drawSheet(view, sv); }, 0));
    }
    const keyRow = view.choices.length ? h('p', 'ns-keys', '', ...(view.choices.length > 1 ? [...view.choices.map((_, i) => h('kbd', '', String(i + 1))), h('span', '', t('choose'))] : []),
      h('kbd', '', 'Enter'), h('span', '', t('confirm')),
      ...view.choices.flatMap((c, i) => (c.end ? [h('kbd', '', t('Hold {n}', { n: String(i + 1) })), h('span', '', t('to confirm'))] : []))) : null;

    // a channel's speaker: their face (a painted portrait, else the drawn one), name and role
    const pslot = view.art.portrait;
    const pic = pslot ? (view.art.scarred && artImg(pslot[0], `${pslot[1]}-scarred`, 'ns-face')) || artImg(pslot[0], pslot[1], 'ns-face') : null;
    const face = pic ?? (view.face ? h('span', 'ns-face drawn') : null);
    if (face && !pic) face.innerHTML = view.face!;
    const who = m.who ? h('div', `ns-who${face ? '' : ' bare'}`, '', face, h('div', '', '', h('b', '', m.who.name), m.who.role ? h('span', '', m.who.role) : null)) : null;
    const timer = sv.timer ? h('div', 'ns-timer', '', h('i')) : null;
    // a plain one-answer message (a person handing something over): the compact card with the amber selection
    const hand = !tpl && m.role === 'cyan' && view.choices.length === 1 && !m.hero && !m.facts && !m.rows.length && m.rx == null && !d;
    const panel = h('section', `ng ${m.role} ns-p ns-main${tpl ? ` ns-${sv.tpl}` : ''}${hand ? ' ns-hand' : ''}`, '',
      head(m),
      timer,
      who,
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
      ] : [quotes(m.lines)]),
      main.length ? h('div', `ns-rows${m.facts ? ' ns-facts' : ''}`, '', ...main) : null,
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
    this.sel = Math.max(0, this.items.findIndex((x) => x.n === 1));
    this.items.forEach((x, i) => x.el.classList.toggle('sel', i === this.sel));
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

  /** Show or hide the lines behind the (i). */
  private info(on?: boolean): void {
    on ??= $('cm-more').hidden === true;
    $('cm-more').hidden = !on;
    $('cm-i').setAttribute('aria-expanded', String(on));
    $('cm-i').classList.toggle('on', on);
  }

  /** The ambush's bar: the share of its time left (0 hides it). */
  timer(left: number): void {
    const ns = $('cm-ng').querySelector<HTMLElement>('.ns-timer i');
    if (ns) ns.style.width = `${Math.min(1, Math.max(0, left)) * 100}%`;
    const bar = $('cm-timer');
    bar.hidden = left <= 0;
    if (left > 0) (bar.firstElementChild as HTMLElement).style.width = `${Math.min(1, left) * 100}%`;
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
      return;
    }
    if (p.up || p.left) this.move(-1);
    else if (p.down || p.right) this.move(1);
    else if (p.a) this.pick(this.sel);
    else if (p.b && !this.view.read) this.pick(1);
  }

  private move(d: number): void {
    const n = this.view?.choices.length ?? 0;
    if (!n) return;
    this.sel = (this.sel + d + n) % n;
    this.render();
  }

  /** Hold-to-confirm for an answer that cannot be undone (0.8 s): the key or the press must stay down, and letting go cancels. */
  private holdEl: HTMLElement | null = null;
  private hold(b: HTMLElement, at: number): void {
    if (this.holdEl === b) return;
    const i = this.items.findIndex((x) => x.el === b);
    if (i < 0 || b.getAttribute('aria-disabled') === 'true') return;
    this.holdEl = b;
    this.sel = i;
    this.items.forEach((x, k) => x.el.classList.toggle('sel', k === i));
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
    if (!c.ok) { this.render(); return; }
    const cb = this.onAnswer;
    this.close();
    cb?.(i);
  }

  private drawRead(v: CommsView): void {
    const box = $('cm-read');
    box.hidden = !v.read;
    if (!v.read) { box.replaceChildren(); return; }
    const r = v.read, top = Math.max(r.them, r.you, 1);
    const bar = (label: string, n: number, cls: string) => {
      const b = h('div', `cm-bar ${cls}`, '', h('span', 'k', label), h('i'), h('b', '', n ? n.toFixed(0) : '—'));
      (b.children[1] as HTMLElement).style.setProperty('--w', `${(n / top) * 100}%`);
      return b;
    };
    const hull = (v.art.owned && artImg('fleet', v.art.owned, 'cm-hull')) || (v.art.ship ? artImg('ship', v.art.ship, 'cm-hull') : null);
    box.replaceChildren(
      ...(hull ? [hull] : []),
      ...(r.bars ? [h('div', 'cm-str', '', bar(t('Them'), r.them, 'them'), bar(t('You'), r.you, 'you'))] : []),
      ...r.rows.map(([k, val], i) => h('div', `cm-row${i === 0 ? ' intent' : ''}`, '', h('span', 'k', k), h('span', 'v', val))),
    );
  }

  private render(): void {
    const v = this.view;
    if (!v) return;
    $('cm-list').replaceChildren(...v.choices.map((c, i) => {
      // one row: the key, the label and its sentence, then what it brings, what it costs and the odds (or what it still needs)
      const chip = (cls: string, text: string) => h('span', `cm-chip ${cls}`, text);
      const chips = c.gains.filter((g) => plain(t(g)) !== plain(c.label)).map((g) => chip(gainClass(g), t(g)));
      const side = c.ok ? c.tags.map((tag) => (/^−/.test(tag) ? chip('cost', tag) : h('span', 'odds', tag))).concat(c.risk ? [h('span', 'risk', c.risk)] : []) : c.needs.map((n) => h('span', 'need', n));
      const sel = i === this.sel;
      const b = h('button', `cm-c${sel ? ' sel' : ''}`, '',
        h('kbd', '', String(i + 1).padStart(2, '0')),
        h('span', 'cm-main', '', h('span', 'cm-l', c.label), c.hint ? h('span', 'cm-h', c.hint) : null, c.ok && c.risk ? h('span', 'cm-risk', c.risk) : null, c.lines.length ? h('span', 'cm-lines', c.lines.join(' · ')) : null),
        c.ok && chips.length ? h('span', 'cm-gains', '', ...chips) : null,
        h('span', 'cm-side', '', ...side),
      ) as HTMLButtonElement;
      b.type = 'button';
      if (c.hint) b.title = c.hint;
      b.setAttribute('aria-disabled', String(!c.ok));
      b.onclick = guarded(this.opened, () => this.pick(i));
      b.onpointerdown = (e) => e.stopPropagation();
      return b;
    }));
    // a long list scrolls inside the card: the highlighted answer stays on screen
    $('cm-list').querySelector('.cm-c.sel')?.scrollIntoView({ block: 'nearest' });
  }
}
