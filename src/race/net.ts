import type { NetMsg } from '../sim/duel/rollback';

// ── the Race's connection to a room (worker/index.ts: /api/race/room/<id>) ──
// A race room is the Duel's two-seat room at its own address (worker/duel.ts ArenaCore, never on the Duel's list):
// the first pilot in starts the room at once, the second drops in and is handed the state by the first. Every device
// runs the room (sim/race/room.ts) and only controls cross the wire (sim/duel/rollback.ts). The seat token is kept for
// the tab, so a blip in the connection comes back to the same seat.

export type RoomMsg =
  | { t: 'seat'; seat: number; token: string; state: 'joining' | 'in' }
  | { t: 'start'; seed: number; ships: Array<string | null> }
  | { t: 'snapreq'; to: number }
  | { t: 'snap'; data: string }
  | { t: 'dropped' }
  | { t: 'full'; max: number }
  | NetMsg;

export type LinkState = 'connecting' | 'open' | 'lost' | 'dead';

/** The room holds a lost seat for 5 s: try again a little past that, then give up. */
const RETRY_FOR = 7_000;
const KEY = 'wayward.race.seat';
const ROOM_ID = /^[a-z0-9]{4,12}$/;

/** The room a shared link names (`?race&r=<id>`), if any. */
export function linkedRoom(): string | null {
  const id = new URLSearchParams(location.search).get('r');
  return id && ROOM_ID.test(id) ? id : null;
}
/** The link that brings a friend straight into a room. */
export const roomLink = (id: string): string => `${location.origin}${location.pathname}?race&r=${id}`;

export class RaceLink {
  state: LinkState = 'connecting';
  seat: number | null = null;
  private ws: WebSocket | null = null;
  private lostAt = Date.now();
  private tries = 0;
  private closing = false;

  constructor(readonly id: string, private readonly onMsg: (m: RoomMsg) => void, private readonly onState: (s: LinkState) => void) {
    this.open();
  }

  send(m: object): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }

  /** Leave for good: the seat is given up at once (a bot takes the ship). */
  leave(): void {
    if (this.closing) return;
    this.closing = true;
    this.send({ t: 'bye' });
    sessionStorage.removeItem(`${KEY}.${this.id}`);
    this.ws?.close(1000, 'bye');
    this.set('dead');
  }

  private open(): void {
    let ws: WebSocket;
    try { ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/race/room/${this.id}`); } catch { this.set('dead'); return; }
    this.ws = ws;
    ws.onopen = () => {
      this.tries = 0;
      // a two-seat room, like a Duel's: the room's own rules hold it to two pilots
      ws.send(JSON.stringify({ t: 'join', token: sessionStorage.getItem(`${KEY}.${this.id}`) ?? undefined, settings: { mode: 'duel' } }));
    };
    ws.onmessage = (e) => {
      let m: RoomMsg;
      try { m = JSON.parse(String(e.data)) as RoomMsg; } catch { return; }
      if (m.t === 'seat') { this.seat = m.seat; sessionStorage.setItem(`${KEY}.${this.id}`, m.token); this.set('open'); }
      if (m.t === 'full' || m.t === 'dropped') { this.closing = true; sessionStorage.removeItem(`${KEY}.${this.id}`); }
      this.onMsg(m);
    };
    ws.onclose = (e) => {
      if (this.ws !== ws || this.closing) return;
      if (e.code === 4000 || e.code === 4001 || e.code === 4002 || e.code === 1000) { sessionStorage.removeItem(`${KEY}.${this.id}`); this.set('dead'); return; }
      if (this.state !== 'lost' && this.state !== 'connecting') { this.lostAt = Date.now(); this.set('lost'); }
      if (Date.now() - this.lostAt > RETRY_FOR) { this.set('dead'); return; }
      const wait = Math.min(2000, 300 * 2 ** this.tries++);
      setTimeout(() => { if (!this.closing) this.open(); }, wait);
    };
  }

  private set(s: LinkState): void {
    if (this.state === s) return;
    this.state = s;
    this.onState(s);
  }
}
