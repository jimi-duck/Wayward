import type { ArmyId } from '../content/duel';
import type { NetMsg } from '../sim/duel/rollback';

// ── the Duel's connection to the arena (worker/duel.ts) ──
// One arena for everyone. A plain GET to /api/duel/arena says how many are in it (the Duel menu); a WebSocket to the
// same address takes a seat. The seat token is kept for the tab (sessionStorage), so a blip in the connection comes
// back to the same seat. A drop is retried for as long as the arena holds the seat (a few seconds); in the fight the
// rollback simply waits meanwhile.

export type RoomMsg =
  | { t: 'seat'; seat: number; token: string; state: 'joining' | 'in' }
  | { t: 'start'; seed: number; ships: Array<string | null> }
  | { t: 'snapreq'; to: number }
  | { t: 'snap'; data: string }
  | { t: 'dropped' }
  | { t: 'full'; max: number }
  | NetMsg;

export type LinkState = 'connecting' | 'open' | 'lost' | 'dead';

/** The arena holds a lost seat for 5 s: try again a little past that, then give up. */
const RETRY_FOR = 7_000;
const KEY = 'wayward.duel.seat';
const PATH = '/api/duel/arena';

function socketUrl(path: string): string {
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${path}`;
}

/** The arena as the menu sees it: pilots in, seats, and while a battle is on its two armies and pilots a side. */
export interface ArenaStatus { pilots: number; max: number; armies: [ArmyId, ArmyId] | null; sides: [number, number]; sideMax: number }

/** How many are in the arena now, or null when it can't be reached. */
export async function arenaStatus(): Promise<ArenaStatus | null> {
  try {
    const r = await fetch(PATH, { cache: 'no-store' });
    if (!r.ok) return null;
    const j = (await r.json()) as Partial<ArenaStatus>;
    if (typeof j.pilots !== 'number' || typeof j.max !== 'number') return null;
    return { pilots: j.pilots, max: j.max, armies: Array.isArray(j.armies) ? j.armies : null, sides: Array.isArray(j.sides) ? j.sides : [0, 0], sideMax: j.sideMax ?? 4 };
  } catch {
    return null;
  }
}

export class ArenaLink {
  state: LinkState = 'connecting';
  seat: number | null = null;
  /** Ever had a seat: a failure before that is "couldn't reach the arena", after it "connection lost". */
  seated = false;
  private ws: WebSocket | null = null;
  private lostAt = Date.now();
  private tries = 0;
  private closing = false;

  constructor(
    private readonly army: ArmyId,
    private readonly onMsg: (m: RoomMsg) => void,
    private readonly onState: (s: LinkState) => void,
  ) {
    this.open();
  }

  send(m: object): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }

  /** Leave for good: the seat is given up at once. */
  leave(): void {
    if (this.closing) return;
    this.closing = true;
    this.send({ t: 'bye' });
    sessionStorage.removeItem(KEY);
    this.ws?.close(1000, 'bye');
    this.set('dead');
  }

  private open(): void {
    let ws: WebSocket;
    try { ws = new WebSocket(socketUrl(PATH)); } catch { this.set('dead'); return; }
    this.ws = ws;
    ws.onopen = () => {
      this.tries = 0;
      ws.send(JSON.stringify({ t: 'join', token: sessionStorage.getItem(KEY) ?? undefined, army: this.army }));
    };
    ws.onmessage = (e) => {
      let m: RoomMsg;
      try { m = JSON.parse(String(e.data)) as RoomMsg; } catch { return; }
      if (m.t === 'seat') { this.seat = m.seat; this.seated = true; sessionStorage.setItem(KEY, m.token); this.set('open'); }
      if (m.t === 'full' || m.t === 'dropped') { this.closing = true; sessionStorage.removeItem(KEY); }
      this.onMsg(m);
    };
    ws.onclose = (e) => {
      if (this.ws !== ws || this.closing) return;
      // replaced by another tab, full, left, or dropped: no point trying again
      if (e.code === 4000 || e.code === 4001 || e.code === 4002 || e.code === 1000) { sessionStorage.removeItem(KEY); this.set('dead'); return; }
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
