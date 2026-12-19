// ── Duel rooms (docs/DUEL.md "Online") ──
// A room is a Durable Object named by its invite code: six seats, a relay between them, and the starts and drop-ins of
// the fight. It runs none of the game: every device simulates the duel and only sends the others its controls
// (src/sim/duel/rollback.ts), which the room passes on to everyone in the same order. Three jobs need the room:
// - it stamps each message with its sender's seat, so no one can speak for another;
// - it names the step a newcomer joins at (later than any controls it has passed on), and asks a device in the fight
//   to hand the newcomer the state;
// - it quits a seat that goes silent (a lost phone, a hidden tab) on its behalf, at the step after the last controls
//   it passed on, so the others are not held waiting.
// A dropped connection keeps its seat for HOLD_MS so the same player can come back with their seat token.
//
// `RoomCore` and `LobbyCore` hold the rules on plain sockets, so tests and the dev server use them without Cloudflare.

export interface Sock { send(data: string): void; close(code?: number, reason?: string): void }

export const SEATS = 6;
/** How long a dropped connection keeps its seat. */
export const HOLD_MS = 30_000;
/** A seat in the fight that sends nothing for this long is quit for it. */
export const SILENT_MS = 5_000;
/** Once two pilots are ready, the rest have this long to ready up before the fight starts without them. */
export const COUNTDOWN_MS = 4_000;
/** A newcomer joins this many steps after the latest controls passed on. */
const JOIN_LEAD = 8;
/** The devices' input delay (sim/duel/rollback.ts): the first steps are idle on every device, so a seat's own
 *  controls start after them. */
const DELAY = 2;
export const CODE = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{5}$/;
const SHIPS = ['wayward', 'scout', 'raptor', 'lancer', 'warbird', 'stalker'];
const IDLE_IN = 0x7f | (1 << 20);
const QUIT = 1 << 23;

type SeatState = 'lobby' | 'joining' | 'in';
interface Seat {
  sock: Sock | null; token: string; ship: string; ready: boolean; goneAt: number;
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

export class RoomCore {
  readonly seats: Array<Seat | null> = Array.from({ length: SEATS }, () => null);
  playing = false;
  /** When the countdown ends (0: none running). */
  startAt = 0;

  constructor(readonly now: () => number = Date.now) {}

  get empty(): boolean { return this.seats.every((s) => !s); }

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
        if (me.state !== 'in' && me.state !== 'joining') return;
        const f = Number(m.f), ins = Array.isArray(m.i) ? (m.i as number[]) : [];
        me.heardAt = this.now();
        if (ins.length) me.last = Math.max(me.last, f + ins.length - 1);
        this.relay(i, { ...m, s: i, room: undefined });
        // the leaver's own quit: from here they are back in the lobby
        if (ins.some((v) => (v & QUIT) !== 0)) this.outOfFight(i, false);
        return;
      }
      case 'sum': this.relay(i, { ...m, s: i }); return;
      case 'snap': {
        const to = Number(m.to), t = this.seats[to];
        if (!t || t.state !== 'joining') return;
        t.sock?.send(JSON.stringify({ t: 'snap', data: m.data }));
        t.state = 'in';
        t.heardAt = this.now();
        this.lobby();
        return;
      }
      case 'ship':
        if (me.state === 'lobby' && SHIPS.includes(String(m.id))) { me.ship = String(m.id); this.lobby(); }
        return;
      case 'ready':
        if (me.state !== 'lobby') return;
        me.ready = !!m.on;
        if (me.ready && this.playing) this.dropIn(i);
        else this.lobby();
        this.countdown();
        return;
      case 'bye': this.leave(i); return;
    }
  }

  /** A socket closed or failed: hold its seat for a while (a seat in the fight is quit if it stays silent). */
  closed(sock: Sock): void {
    const i = this.seatOf(sock);
    if (i === null) return;
    const s = this.seats[i]!;
    s.sock = null; s.goneAt = this.now();
    if (s.state === 'lobby') s.ready = false;
    this.lobby();
    this.countdown();
  }

  /** Call about once a second: starts a counted-down fight, quits silent seats, frees seats not come back. */
  sweep(): void {
    const now = this.now();
    if (this.startAt && now >= this.startAt) this.start();
    this.seats.forEach((s, i) => {
      if (!s) return;
      if (s.state === 'in' && now - s.heardAt >= SILENT_MS) {
        // the step after the last controls passed on: everyone has had those, so everyone quits it there
        this.relay(i, { t: 'in', s: i, f: s.last + 1, i: [IDLE_IN | QUIT], ack: [], fr: 0, adv: [], room: true });
        this.outOfFight(i, true);
      }
      if (s.state === 'joining' && now - s.askedAt > 5000) this.askHandover(i);
      if (!s.sock && now - s.goneAt >= HOLD_MS) this.leave(i);
    });
  }

  private join(sock: Sock, m: Record<string, unknown>): void {
    // back with a seat token: the same seat
    const back = typeof m.token === 'string' ? this.seats.findIndex((s) => s?.token === m.token) : -1;
    if (back >= 0) {
      const s = this.seats[back]!;
      if (s.sock && s.sock !== sock) s.sock.close(4000, 'replaced');
      s.sock = sock;
      sock.send(JSON.stringify({ t: 'seat', seat: back, token: s.token, playing: this.playing, state: s.state }));
      this.lobby();
      return;
    }
    const free = this.seats.findIndex((s) => s === null);
    if (free < 0) { sock.send(JSON.stringify({ t: 'full' })); sock.close(4001, 'full'); return; }
    const ship = SHIPS.includes(String(m.ship)) ? String(m.ship) : 'wayward';
    this.seats[free] = { sock, token: token(), ship, ready: false, goneAt: 0, state: 'lobby', last: -1, heardAt: 0, askedAt: 0, askedOf: -1 };
    sock.send(JSON.stringify({ t: 'seat', seat: free, token: this.seats[free]!.token, playing: this.playing, state: 'lobby' }));
    this.lobby();
  }

  private leave(i: number): void {
    const s = this.seats[i];
    if (!s) return;
    if (s.state === 'in') this.relay(i, { t: 'in', s: i, f: s.last + 1, i: [IDLE_IN | QUIT], ack: [], fr: 0, adv: [], room: true });
    s.sock?.close(1000, 'left');
    this.seats[i] = null;
    this.endIfEmpty();
    this.lobby();
    this.countdown();
  }

  /** A seat is out of the fight (quit by its own hand, or for silence); it stays in the room's lobby. */
  private outOfFight(i: number, silent: boolean): void {
    const s = this.seats[i]!;
    s.state = 'lobby'; s.ready = false; s.last = -1;
    if (silent) s.sock?.send(JSON.stringify({ t: 'dropped' }));
    this.endIfEmpty();
    this.lobby();
  }

  private endIfEmpty(): void {
    if (this.playing && !this.seats.some((s) => s && (s.state === 'in' || s.state === 'joining'))) this.playing = false;
  }

  /** Two or more ready and no fight on: count down; fewer: stop counting. */
  private countdown(): void {
    if (this.playing) { this.startAt = 0; return; }
    const ready = this.seats.filter((s) => s?.sock && s.ready).length;
    const waiting = this.seats.filter((s) => s?.sock && !s.ready).length;
    if (ready < 2) { if (this.startAt) { this.startAt = 0; this.lobby(); } return; }
    // everyone in the room is ready: no need to wait
    if (waiting === 0) { this.start(); return; }
    if (!this.startAt) { this.startAt = this.now() + COUNTDOWN_MS; this.lobby(); }
  }

  private start(): void {
    this.startAt = 0;
    const ships: Array<string | null> = this.seats.map((s) => (s?.sock && s.ready ? s.ship : null));
    if (ships.filter(Boolean).length < 2) { this.lobby(); return; }
    const r = new Uint32Array(1);
    crypto.getRandomValues(r);
    const msg = JSON.stringify({ t: 'start', seed: r[0]! >>> 0, ships });
    const now = this.now();
    this.seats.forEach((s) => {
      if (!s?.sock || !s.ready) return;
      s.state = 'in'; s.ready = false; s.last = DELAY - 1; s.heardAt = now;
      s.sock.send(msg);
    });
    this.playing = true;
    this.lobby();
  }

  /** A pilot readies while the fight is on: they join at a step past every control passed on. */
  private dropIn(i: number): void {
    const s = this.seats[i]!;
    let last = 0;
    for (const q of this.seats) if (q?.state === 'in') last = Math.max(last, q.last);
    const f = last + 1 + JOIN_LEAD;
    s.state = 'joining'; s.ready = false; s.last = f - 1; s.heardAt = this.now();
    const msg = { t: 'join', seat: i, ship: s.ship, f };
    this.relay(-1, msg);
    this.askHandover(i);
    this.lobby();
  }

  /** Asks a device in the fight (the next one round from the last asked) to hand a newcomer the state. */
  private askHandover(i: number): void {
    const s = this.seats[i]!;
    const ins = this.seats.map((q, j) => (q?.state === 'in' && q.sock ? j : -1)).filter((j) => j >= 0);
    if (!ins.length) { s.state = 'lobby'; this.endIfEmpty(); this.lobby(); return; }
    const of = ins.find((j) => j > s.askedOf) ?? ins[0]!;
    s.askedOf = of; s.askedAt = this.now();
    this.seats[of]!.sock!.send(JSON.stringify({ t: 'snapreq', to: i }));
  }

  /** To every seat in the fight or joining it, but the sender. */
  private relay(from: number, m: object): void {
    const raw = JSON.stringify(m);
    this.seats.forEach((s, j) => { if (j !== from && s?.sock && (s.state === 'in' || s.state === 'joining')) s.sock.send(raw); });
  }

  /** Every seat's ship, readiness and place, to everyone. */
  private lobby(): void {
    const view = this.seats.map((s) => (s ? { here: !!s.sock, ship: s.ship, ready: s.ready, state: s.state } : null));
    const msg = JSON.stringify({ t: 'lobby', seats: view, playing: this.playing, startIn: this.startAt ? Math.max(0, this.startAt - this.now()) : 0 });
    for (const s of this.seats) s?.sock?.send(msg);
  }

  private seatOf(sock: Sock): number | null {
    const i = this.seats.findIndex((s) => s?.sock === sock);
    return i >= 0 ? i : null;
  }
}

/** Quick match: people wait in the lobby; a room is made once two are there, and anyone arriving within a few seconds
 *  joins the same one (up to the seats). */
export class LobbyCore {
  private waiting: Sock[] = [];
  private code = '';
  private codeAt = 0;
  private sent = 0;

  constructor(private readonly newCode: () => string, private readonly now: () => number = Date.now) {}

  arrive(sock: Sock): void {
    // a room made a moment ago still has seats: send the newcomer there
    if (this.code && this.now() - this.codeAt < 20_000 && this.sent < SEATS) {
      this.sent++;
      sock.send(JSON.stringify({ t: 'match', code: this.code }));
      sock.close(1000, 'matched');
      return;
    }
    this.waiting.push(sock);
    if (this.waiting.length < 2) { sock.send(JSON.stringify({ t: 'wait' })); return; }
    this.code = this.newCode(); this.codeAt = this.now(); this.sent = 0;
    const msg = JSON.stringify({ t: 'match', code: this.code });
    for (const w of this.waiting) { w.send(msg); w.close(1000, 'matched'); this.sent++; }
    this.waiting = [];
  }

  closed(sock: Sock): void { this.waiting = this.waiting.filter((w) => w !== sock); }
}

/** A fresh invite code. */
export function newCode(): string {
  const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', b = new Uint8Array(5);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => A[x % A.length]).join('');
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

export class DuelRoom {
  private readonly core = new RoomCore();
  private armed = false;

  constructor(private readonly state: AlarmState) {}

  fetch(request: Request): Response {
    return upgrade(request, (ws) => {
      ws.addEventListener('message', (e) => { if (typeof e.data === 'string' && e.data.length < MAX_MSG) this.core.message(ws, e.data); });
      const gone = (): void => this.core.closed(ws);
      ws.addEventListener('close', gone);
      ws.addEventListener('error', gone);
      this.arm();
    });
  }

  /** The sweep runs once a second while anyone is in the room. */
  private arm(): void {
    if (this.armed) return;
    this.armed = true;
    void this.state.storage.setAlarm(Date.now() + 1000);
  }

  alarm(): void {
    this.armed = false;
    this.core.sweep();
    if (!this.core.empty) this.arm();
  }
}

export class DuelLobby {
  private readonly core = new LobbyCore(newCode);

  fetch(request: Request): Response {
    return upgrade(request, (ws) => {
      this.core.arrive(ws);
      ws.addEventListener('close', () => this.core.closed(ws));
      ws.addEventListener('error', () => this.core.closed(ws));
    });
  }
}
