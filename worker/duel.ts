// ── The Duel's battles (docs/DUEL.md "Online") ──
// Every battle is a Durable Object of its own, named by its address (`/api/duel/battle/<id>`), with eight seats, a relay between them, and the starts and
// drop-ins of the battle. Each pilot asks for an army; the first in sets the battle's two armies (content/duel.ts
// armiesOf) and later ones join a side (the sim decides it by the same rule: their army's side unless it is full or
// not in this battle, then the side with fewer pilots). It runs none of the game: every device simulates the fight and only sends the others its
// controls (src/sim/duel/rollback.ts), which the arena passes on to everyone in the same order. Its jobs:
// - the first pilot in starts a fight at once, alone if need be; later ones drop into it, until all eight seats are
//   taken ("full"); the fight ends when the last pilot leaves, and the next one in starts a fresh one;
// - it stamps each message with its sender's seat, so no one can speak for another;
// - it names the step a newcomer joins at (later than any controls it has passed on), and asks a device in the fight
//   to hand the newcomer the state;
// - it quits a seat that goes silent (a lost phone, a hidden tab) on its behalf, at the step after the last controls
//   it passed on, so the others are not held waiting.
// A dropped connection keeps its seat for a few seconds, so a blip comes back to the same seat with its token.
//
// Whoever creates a battle sets its kind, bots and points (`BattleSettings`, sent with the first join). A Duel takes two
// pilots, one a corner; a third is told it is full. Each battle tells the
// list (`ListCore`, one more object of the same class, named "list") who is in it every few seconds; the Duel menu
// reads the list (`GET /api/duel/battles`) to show the open battles, and a battle nobody is in drops off it.
//
// `ArenaCore` and `ListCore` hold the rules on plain sockets and maps, so tests and the dev server use them without
// Cloudflare.

import { ARMIES, armiesOf, BATTLE_ID, cleanSettings, DEFAULT_SETTINGS, DUEL_PILOTS, isArmy, SIDE_MAX, type ArmyId, type BattleSettings } from '../src/content/duel';

export interface Sock { send(data: string): void; close(code?: number, reason?: string): void }

/** Pilots in the arena at once (content/duel.ts MAX_PILOTS). */
export const SEATS = 8;
/** A seat in the fight that sends nothing for this long, while others are held waiting for it, is quit for it; a lost
 *  connection is held as long. */
export const SILENT_MS = 5_000;
/** Alone in the arena nobody waits on you, so silence is let run this long before the seat is freed. */
export const LONE_MS = 30_000;
/** A device just started or handed in has its fight view to build (shaders, on a phone): its silence counts from this
 *  much later. */
export const GRACE_MS = 10_000;
/** A race room's silence limit: its race view is built mid-room (when the race starts, not when the pilot came in), so a
 *  phone compiling shaders then has no grace; a friend held up meanwhile sees "Waiting for your friend's connection". */
export const RACE_SILENT_MS = 12_000;
/** A newcomer joins this many steps after the latest controls passed on. */
const JOIN_LEAD = 8;
/** The devices' input delay (sim/duel/rollback.ts): the first steps are idle on every device, so a seat's own
 *  controls start after them. */
const DELAY = 2;
const IDLE_IN = 0x7f | (1 << 20);
const QUIT = 1 << 23;

type SeatState = 'joining' | 'in';
interface Seat {
  sock: Sock | null; token: string; army: ArmyId; goneAt: number;
  /** The side it flies on (0 or 1), once in a battle. */
  side: number;
  state: SeatState;
  /** The last step of this seat's controls passed on, and when it last sent any. */
  last: number; heardAt: number;
  /** While joining: when the hand-over was asked for, and of whom. */
  askedAt: number; askedOf: number;
}

function token(): string {
  const b = new Uint8Array(12);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

/** A send that cannot throw: a socket can close between our hearing of it and the next message out. */
function post(sock: Sock | null, data: string): void {
  try { sock?.send(data); } catch { /* closed: its own close event tidies up */ }
}

export class ArenaCore {
  readonly seats: Array<Seat | null> = Array.from({ length: SEATS }, () => null);
  playing = false;
  /** The battle's two armies while anyone is in it. */
  armies: [ArmyId, ArmyId] | null = null;
  /** Its bots and points: the creator's, kept for as long as the battle lives. */
  settings: BattleSettings = { ...DEFAULT_SETTINGS };
  /** How long a seat in company may be silent before it is quit (a race room's is longer). */
  silentMs = SILENT_MS;

  constructor(readonly now: () => number = Date.now) {}

  get empty(): boolean { return this.seats.every((s) => !s); }
  /** Pilots in the arena or on their way in. */
  get pilots(): number { return this.seats.filter(Boolean).length; }
  /** Pilots the battle takes: eight, or a Duel's two. */
  get max(): number { return this.settings.mode === 'duel' ? DUEL_PILOTS : SEATS; }
  /** Pilots on each side. */
  sides(): [number, number] {
    const n: [number, number] = [0, 0];
    for (const s of this.seats) if (s && s.side >= 0) n[s.side as 0 | 1]++;
    return n;
  }
  /** What the Duel menu shows before anyone goes in: how many are in, and while a battle is on, its armies and sides. */
  status(): BattleStatus {
    return { pilots: this.pilots, max: this.max, armies: this.playing ? this.armies : null, sides: this.sides(), sideMax: this.settings.mode === 'duel' ? 1 : SIDE_MAX, ...this.settings };
  }

  /** The side a newcomer of this army goes to (sim/duel/world.ts sideFor, the same rule). */
  private sideFor(army: ArmyId): number {
    const n = this.sides();
    // a Duel: the corner nobody is in
    if (this.settings.mode === 'duel') return n[0] <= n[1] ? 0 : 1;
    const mine = this.armies ? this.armies.indexOf(army) : -1;
    if (mine >= 0 && n[mine]! < SIDE_MAX) return mine;
    return n[0] <= n[1] ? 0 : 1;
  }

  message(sock: Sock, raw: string): void {
    let m: Record<string, unknown>;
    try { m = JSON.parse(raw) as Record<string, unknown>; } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'join') { this.join(sock, m); return; }
    const i = this.seatOf(sock);
    if (i === null) return;
    const me = this.seats[i]!;
    switch (m.t) {
      case 'in': {
        const f = Number(m.f), ins = Array.isArray(m.i) ? (m.i as number[]) : [];
        me.heardAt = this.now();
        if (ins.length) me.last = Math.max(me.last, f + ins.length - 1);
        this.relay(i, { ...m, s: i, room: undefined });
        // the pilot's own quit: the seat is free from here
        if (ins.some((v) => (v & QUIT) !== 0)) { this.seats[i] = null; this.after(); }
        return;
      }
      case 'sum': this.relay(i, { ...m, s: i }); return;
      case 'snap': {
        const to = Number(m.to), t = this.seats[to];
        if (!t || t.state !== 'joining') return;
        post(t.sock, JSON.stringify({ t: 'snap', data: m.data }));
        t.state = 'in';
        t.heardAt = this.now() + GRACE_MS;
        return;
      }
      case 'bye': this.leave(i); return;
    }
  }

  /** A socket closed or failed: hold its seat for a moment (the sweep quits it if it stays away). */
  closed(sock: Sock): void {
    const i = this.seatOf(sock);
    if (i === null) return;
    const s = this.seats[i]!;
    s.sock = null; s.goneAt = this.now();
  }

  /** Call about once a second: quits silent seats, asks again for a stuck hand-over. */
  sweep(): void {
    const now = this.now();
    this.seats.forEach((s, i) => {
      if (!s) return;
      // nobody else in or coming: nobody is held up, so a quiet pilot (a phone looking at another app) keeps its seat longer
      const company = this.seats.some((q, j) => j !== i && q);
      if (s.state === 'in' && now - s.heardAt >= (company ? this.silentMs : LONE_MS)) {
        // the step after the last controls passed on: everyone has had those, so everyone quits it there
        this.relay(i, { t: 'in', s: i, f: s.last + 1, i: [IDLE_IN | QUIT], ack: [], fr: 0, adv: [], room: true });
        post(s.sock, JSON.stringify({ t: 'dropped' }));
        s.sock?.close(4002, 'dropped');
        this.seats[i] = null;
      } else if (s.state === 'joining' && (now - s.askedAt > 4000 || (!s.sock && now - s.goneAt >= SILENT_MS))) {
        if (!s.sock) this.seats[i] = null;
        else this.askHandover(i);
      }
    });
    this.after();
  }

  private join(sock: Sock, m: Record<string, unknown>): void {
    // back with a seat token: the same seat
    const back = typeof m.token === 'string' ? this.seats.findIndex((s) => s?.token === m.token) : -1;
    if (back >= 0) {
      const s = this.seats[back]!;
      if (s.sock && s.sock !== sock) s.sock.close(4000, 'replaced');
      s.sock = sock;
      post(sock, JSON.stringify({ t: 'seat', seat: back, token: s.token, state: s.state }));
      return;
    }
    // the first one into an empty battle (its creator, or the first back after everyone left) may set it up
    if (this.empty && m.settings) this.settings = cleanSettings(m.settings);
    const free = this.pilots >= this.max ? -1 : this.seats.findIndex((s) => s === null);
    if (free < 0) { post(sock, JSON.stringify({ t: 'full', max: this.max })); sock.close(4001, 'full'); return; }
    const army: ArmyId = isArmy(m.army) ? m.army : 'custody';
    const s: Seat = { sock, token: token(), army, side: -1, goneAt: 0, state: 'joining', last: -1, heardAt: this.now(), askedAt: 0, askedOf: -1 };
    this.seats[free] = s;
    post(sock, JSON.stringify({ t: 'seat', seat: free, token: s.token, state: 'joining' }));
    if (this.seats.some((q) => q?.state === 'in')) this.dropIn(free);
    else this.startFresh();
  }

  private leave(i: number): void {
    const s = this.seats[i];
    if (!s) return;
    if (s.state === 'in') this.relay(i, { t: 'in', s: i, f: s.last + 1, i: [IDLE_IN | QUIT], ack: [], fr: 0, adv: [], room: true });
    try { s.sock?.close(1000, 'left'); } catch { /* already closed */ }
    this.seats[i] = null;
    this.after();
  }

  /** After someone goes: the fight ends with the last pilot; anyone still waiting to join starts a fresh one. */
  private after(): void {
    if (this.seats.some((s) => s?.state === 'in')) return;
    this.playing = false;
    this.armies = null;
    for (const s of this.seats) if (s) s.side = -1;
    if (this.seats.some((s) => s?.state === 'joining' && s.sock)) this.startFresh();
  }

  /** Nobody in the fight: everyone waiting to join starts a new one together, from step 0. */
  private startFresh(): void {
    const ships = this.seats.map((s) => (s?.state === 'joining' && s.sock ? ARMIES[s.army].ships[0] : null));
    if (!ships.some(Boolean)) return;
    this.armies = armiesOf(ships);
    // sides in seat order, as the sim's newDuel gives them
    for (const s of this.seats) if (s) s.side = -1;
    this.seats.forEach((s, i) => { if (s && ships[i]) s.side = this.sideFor(s.army); });
    const r = new Uint32Array(1);
    crypto.getRandomValues(r);
    const msg = JSON.stringify({ t: 'start', seed: r[0]! >>> 0, ships, ...this.settings });
    const now = this.now();
    this.seats.forEach((s, i) => {
      if (!s || ships[i] === null) return;
      s.state = 'in'; s.last = DELAY - 1; s.heardAt = now + GRACE_MS;
      post(s.sock, msg);
    });
    this.playing = true;
  }

  /** A fight is on: the newcomer joins at a step past every control passed on. */
  private dropIn(i: number): void {
    const s = this.seats[i]!;
    let last = 0;
    for (const q of this.seats) if (q?.state === 'in') last = Math.max(last, q.last);
    const f = last + 1 + JOIN_LEAD;
    s.last = f - 1; s.heardAt = this.now();
    s.side = this.sideFor(s.army);
    this.relay(-1, { t: 'join', seat: i, ship: ARMIES[s.army].ships[0], f });
    this.askHandover(i);
  }

  /** Asks a device in the fight (the next one round from the last asked) to hand a newcomer the state. */
  private askHandover(i: number): void {
    const s = this.seats[i]!;
    s.askedAt = this.now();
    const ins = this.seats.map((q, j) => (q?.state === 'in' && q.sock ? j : -1)).filter((j) => j >= 0);
    // nobody in the fight can answer just now: the sweep asks again (or, once they are quit, starts afresh)
    if (!ins.length) return;
    const of = ins.find((j) => j > s.askedOf) ?? ins[0]!;
    s.askedOf = of;
    post(this.seats[of]!.sock, JSON.stringify({ t: 'snapreq', to: i }));
  }

  /** To every seat in the fight or joining it, but the sender. */
  private relay(from: number, m: object): void {
    const raw = JSON.stringify(m);
    this.seats.forEach((s, j) => { if (j !== from && s?.sock) post(s.sock, raw); });
  }

  private seatOf(sock: Sock): number | null {
    const i = this.seats.findIndex((s) => s?.sock === sock);
    return i >= 0 ? i : null;
  }
}

/** What the menu shows of a battle. */
export interface BattleStatus extends BattleSettings { pilots: number; max: number; armies: [ArmyId, ArmyId] | null; sides: [number, number]; sideMax: number }
export interface BattleRow extends BattleStatus { id: string }

/** A battle that hasn't reported for this long is gone from the list. */
export const LIST_TTL = 12_000;
/** At most this many battles on the list, the fullest first. */
const LIST_MAX = 20;

/** The open battles, as their rooms last reported them. */
export class ListCore {
  private readonly rows = new Map<string, { row: BattleRow; at: number }>();
  constructor(readonly now: () => number = Date.now) {}

  report(id: string, st: BattleStatus): void {
    if (!BATTLE_ID.test(id)) return;
    if (st.pilots <= 0) { this.rows.delete(id); return; }
    this.rows.set(id, { row: { ...st, id }, at: this.now() });
  }

  list(): BattleRow[] {
    const now = this.now();
    for (const [id, r] of this.rows) if (now - r.at > LIST_TTL) this.rows.delete(id);
    return [...this.rows.values()].map((r) => r.row).sort((a, b) => b.pilots - a.pilots || a.id.localeCompare(b.id)).slice(0, LIST_MAX);
  }
}

// ── the Cloudflare side: thin wrappers that accept WebSockets ──

interface WebSocketLike extends Sock {
  accept(): void;
  addEventListener(type: 'message', fn: (e: { data: unknown }) => void): void;
  addEventListener(type: 'close' | 'error', fn: () => void): void;
}
declare const WebSocketPair: { new (): { 0: WebSocketLike; 1: WebSocketLike } };
interface AlarmState { storage: { setAlarm(at: number): Promise<void> } }

/** The largest message a device may send: a hand-over carries the whole state. */
const MAX_MSG = 1_000_000;

function upgrade(request: Request, take: (ws: WebSocketLike) => void): Response {
  if (request.headers.get('Upgrade') !== 'websocket') return new Response('expected a WebSocket', { status: 426 });
  const pair = new WebSocketPair();
  const server = pair[1];
  server.accept();
  take(server);
  return new Response(null, { status: 101, webSocket: pair[0] } as ResponseInit);
}

interface RoomEnv { DUEL_ROOMS?: { idFromName(name: string): unknown; get(id: unknown): { fetch(request: Request): Promise<Response> } } }

/** Report to the list at least this often while anyone is in (well inside its TTL). */
const REPORT_EVERY = 4_000;

/** One object, one of two jobs by the address it is asked at: a battle (a plain GET answers who is in it, a WebSocket
 *  takes a seat), or the list of open battles (`/api/duel/list`: GET reads it, POST is a battle's report). */
export class DuelRoom {
  private readonly core = new ArenaCore();
  private readonly listCore = new ListCore();
  private armed = false;
  /** The battle's address, learnt from the first request ("arena" for the old one address). */
  private name = '';
  private reported = '';
  private reportedAt = 0;

  constructor(private readonly state: AlarmState, private readonly env: RoomEnv = {}) {}

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/duel/list') {
      if (request.method === 'POST') {
        try {
          const b = (await request.json()) as { id?: unknown; status?: BattleStatus };
          if (typeof b.id === 'string' && b.status) this.listCore.report(b.id, b.status);
        } catch { /* not a report */ }
        return new Response('ok');
      }
      return new Response(JSON.stringify(this.listCore.list()), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
    }
    // a race room (/api/race/room/<id>) has no list name, so it never reports to the Duel's list
    if (!this.name) {
      this.name = url.pathname.match(/^\/api\/duel\/battle\/([a-z0-9]+)$/)?.[1] ?? (url.pathname.startsWith('/api/race/') ? '-' : 'arena');
      if (this.name === '-') this.core.silentMs = RACE_SILENT_MS;
    }
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response(JSON.stringify(this.core.status()), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
    }
    return upgrade(request, (ws) => {
      ws.addEventListener('message', (e) => { if (typeof e.data === 'string' && e.data.length < MAX_MSG) this.core.message(ws, e.data); });
      const gone = (): void => this.core.closed(ws);
      ws.addEventListener('close', gone);
      ws.addEventListener('error', gone);
      this.arm();
    });
  }

  /** The sweep runs once a second while anyone is in the battle. */
  private arm(): void {
    if (this.armed) return;
    this.armed = true;
    void this.state.storage.setAlarm(Date.now() + 1000);
  }

  alarm(): void {
    this.armed = false;
    this.core.sweep();
    this.report();
    if (!this.core.empty) this.arm();
  }

  /** Tells the list who is in, when that changed or every few seconds; an empty battle once, so it drops off. */
  private report(): void {
    const ns = this.env.DUEL_ROOMS;
    if (!ns || !BATTLE_ID.test(this.name)) return;
    const st = this.core.status(), raw = JSON.stringify(st), now = Date.now();
    if (raw === this.reported && now - this.reportedAt < REPORT_EVERY) return;
    this.reported = raw; this.reportedAt = now;
    const body = JSON.stringify({ id: this.name, status: st });
    void ns.get(ns.idFromName('list')).fetch(new Request('https://duel/api/duel/list', { method: 'POST', body })).catch(() => undefined);
  }
}
