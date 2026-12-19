import type { NetMsg } from '../sim/duel/rollback';

// ── the Duel's connection to its room (worker/duel.ts) ──
// One WebSocket to /api/duel/room/<code>. The seat token is kept for the tab (sessionStorage), so a dropped
// connection comes back to the same seat. A drop is retried for as long as the room holds the seat (30 s); in a fight
// the rollback simply waits, and the room drops a device that stays quiet past 5 s so the others fly on.

/** One seat as the room tells it: here (connected), the ship picked, ready, and where it is (lobby, joining, in the fight). */
export interface SeatView { here: boolean; ship: string; ready: boolean; state: 'lobby' | 'joining' | 'in' }

export type RoomMsg =
  | { t: 'seat'; seat: number; token: string; playing: boolean; state: SeatView['state'] }
  | { t: 'lobby'; seats: Array<SeatView | null>; playing: boolean; startIn: number }
  | { t: 'start'; seed: number; ships: Array<string | null> }
  | { t: 'snapreq'; to: number }
  | { t: 'snap'; data: string }
  | { t: 'dropped' }
  | { t: 'full' }
  | NetMsg;

export type LinkState = 'connecting' | 'open' | 'lost' | 'dead';

const RETRY_FOR = 30_000;
const CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** A fresh invite code (the room makes itself on the first join). */
export function inviteCode(): string {
  const b = new Uint8Array(5);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => CHARS[x % CHARS.length]).join('');
}

/** A code as typed: upper case, spaces and dashes gone. (Codes leave out O, 0, I, L and 1, so none is misread.) */
export function cleanCode(s: string): string {
  return s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
}

export const isCode = (s: string): boolean => /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{5}$/.test(s);

/** The link a host shares: opens the game straight into the room. */
export function inviteLink(code: string): string {
  const u = new URL(location.href);
  u.search = `?duel=${code}`;
  u.hash = '';
  return u.toString();
}

function socketUrl(path: string): string {
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${path}`;
}

export class RoomLink {
  state: LinkState = 'connecting';
  seat: number | null = null;
  private ws: WebSocket | null = null;
  private lostAt = 0;
  private tries = 0;
  private closing = false;
  private readonly key: string;

  constructor(
    readonly code: string,
    private readonly ship: string,
    private readonly onMsg: (m: RoomMsg) => void,
    private readonly onState: (s: LinkState) => void,
  ) {
    this.key = `wayward.duel.${code}`;
    this.open();
  }

  send(m: object): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }

  /** Leave for good: the seat is given up at once. */
  leave(): void {
    this.closing = true;
    this.send({ t: 'bye' });
    sessionStorage.removeItem(this.key);
    this.ws?.close(1000, 'bye');
    this.set('dead');
  }

  private open(): void {
    const ws = new WebSocket(socketUrl(`/api/duel/room/${this.code}`));
    this.ws = ws;
    ws.onopen = () => {
      this.tries = 0;
      ws.send(JSON.stringify({ t: 'join', token: sessionStorage.getItem(this.key) ?? undefined, ship: this.ship }));
    };
    ws.onmessage = (e) => {
      let m: RoomMsg;
      try { m = JSON.parse(String(e.data)) as RoomMsg; } catch { return; }
      if (m.t === 'seat') { this.seat = m.seat; sessionStorage.setItem(this.key, m.token); this.set('open'); }
      this.onMsg(m);
    };
    ws.onclose = (e) => {
      if (this.ws !== ws || this.closing) return;
      if (e.code === 4001 || e.code === 4000 || e.code === 1000) { this.set('dead'); return; }
      if (this.state !== 'lost') { this.lostAt = Date.now(); this.set('lost'); }
      if (Date.now() - this.lostAt > RETRY_FOR) { this.set('dead'); return; }
      const wait = Math.min(4000, 400 * 2 ** this.tries++);
      setTimeout(() => { if (!this.closing) this.open(); }, wait);
    };
  }

  private set(s: LinkState): void {
    if (this.state === s) return;
    this.state = s;
    this.onState(s);
  }
}

/** Quick match: waits in the lobby until someone else does, then hands back a room code. */
export function quickMatch(onCode: (code: string) => void, onFail: () => void): () => void {
  const ws = new WebSocket(socketUrl('/api/duel/match'));
  let done = false;
  ws.onmessage = (e) => {
    try {
      const m = JSON.parse(String(e.data)) as { t: string; code?: string };
      if (m.t === 'match' && m.code) { done = true; onCode(m.code); }
    } catch { /* ignore */ }
  };
  ws.onclose = () => { if (!done) onFail(); };
  return () => { done = true; ws.close(); };
}
