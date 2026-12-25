import { BATTLE_ID, type ArmyId, type BattleSettings } from '../content/duel';
import type { NetMsg } from '../sim/duel/rollback';

// ── the Duel's connection to a battle (worker/duel.ts) ──
// Every battle has an address, /api/duel/battle/<id>: a plain GET says who is in it, a WebSocket takes a seat.
// /api/duel/battles lists the open ones for the menu. The seat token is kept for the tab (sessionStorage), so a blip in the connection comes
// back to the same seat. A drop is retried for as long as the arena holds the seat (a few seconds); in the fight the
// rollback simply waits meanwhile.

export type RoomMsg =
  | { t: 'seat'; seat: number; token: string; state: 'joining' | 'in' }
  | { t: 'start'; seed: number; ships: Array<string | null>; fill?: number; goal?: number }
  | { t: 'snapreq'; to: number }
  | { t: 'snap'; data: string }
  | { t: 'dropped' }
  | { t: 'full'; max: number }
  | NetMsg;

export type LinkState = 'connecting' | 'open' | 'lost' | 'dead';

/** The arena holds a lost seat for 5 s: try again a little past that, then give up. */
const RETRY_FOR = 7_000;
const KEY = 'wayward.duel.seat';
const path = (id: string): string => `/api/duel/battle/${id}`;

/** A new battle's address: six letters and digits, no look-alikes. */
export function newBattleId(): string {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789', b = new Uint8Array(6);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => abc[x % abc.length]).join('');
}
/** The battle a shared link names (`?duel&b=<id>`), if any. */
export function linkedBattle(): string | null {
  const id = new URLSearchParams(location.search).get('b');
  return id && BATTLE_ID.test(id) ? id : null;
}
/** The link that brings someone straight to a battle. */
export const battleLink = (id: string): string => `${location.origin}${location.pathname}?duel&b=${id}`;

function socketUrl(path: string): string {
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${path}`;
}

/** A battle as the menu sees it: pilots in, seats, its settings, and while it is on its two armies and pilots a side. */
export interface BattleInfo extends BattleSettings { id: string; pilots: number; max: number; armies: [ArmyId, ArmyId] | null; sides: [number, number]; sideMax: number }

function info(id: string, j: Partial<BattleInfo>): BattleInfo | null {
  if (typeof j.pilots !== 'number' || typeof j.max !== 'number') return null;
  return {
    id, pilots: j.pilots, max: j.max, armies: Array.isArray(j.armies) ? j.armies : null, sides: Array.isArray(j.sides) ? j.sides : [0, 0],
    sideMax: j.sideMax ?? 4, fill: j.fill ?? 3, goal: j.goal ?? 20, mode: j.mode === 'duel' ? 'duel' : 'war',
  };
}

/** The open battles (someone in them), or null when the list can't be reached. */
export async function battleList(): Promise<BattleInfo[] | null> {
  try {
    const r = await fetch('/api/duel/battles', { cache: 'no-store' });
    if (!r.ok) return null;
    const j = (await r.json()) as Array<Partial<BattleInfo>>;
    return Array.isArray(j) ? j.flatMap((x) => (typeof x.id === 'string' && BATTLE_ID.test(x.id) ? [info(x.id, x)] : [])).filter((x): x is BattleInfo => !!x) : null;
  } catch {
    return null;
  }
}

/** One battle's state now (a shared link's), or null when it can't be reached. */
export async function battleStatus(id: string): Promise<BattleInfo | null> {
  try {
    const r = await fetch(path(id), { cache: 'no-store' });
    return r.ok ? info(id, (await r.json()) as Partial<BattleInfo>) : null;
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
    readonly id: string,
    private readonly army: ArmyId,
    /** Sent with the join: they set the battle up if it is empty (its creator). */
    private readonly settings: BattleSettings | null,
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
    sessionStorage.removeItem(`${KEY}.${this.id}`);
    this.ws?.close(1000, 'bye');
    this.set('dead');
  }

  private open(): void {
    let ws: WebSocket;
    try { ws = new WebSocket(socketUrl(path(this.id))); } catch { this.set('dead'); return; }
    this.ws = ws;
    ws.onopen = () => {
      this.tries = 0;
      ws.send(JSON.stringify({ t: 'join', token: sessionStorage.getItem(`${KEY}.${this.id}`) ?? undefined, army: this.army, settings: this.settings ?? undefined }));
    };
    ws.onmessage = (e) => {
      let m: RoomMsg;
      try { m = JSON.parse(String(e.data)) as RoomMsg; } catch { return; }
      if (m.t === 'seat') { this.seat = m.seat; this.seated = true; sessionStorage.setItem(`${KEY}.${this.id}`, m.token); this.set('open'); }
      if (m.t === 'full' || m.t === 'dropped') { this.closing = true; sessionStorage.removeItem(`${KEY}.${this.id}`); }
      this.onMsg(m);
    };
    ws.onclose = (e) => {
      if (this.ws !== ws || this.closing) return;
      // replaced by another tab, full, left, or dropped: no point trying again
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
