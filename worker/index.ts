// ── the game's Worker: the static build, the owner's performance reports (docs/PERF.md "Reports from real devices")
// and the Duel's rooms (worker/duel.ts) ──
// Everything is the static game (`dist/`, the ASSETS binding) except /api/*, which only this file answers (wrangler.jsonc
// run_worker_first). A report is filed under a random 32-hex key made on the device (src/ui/telemetry.ts); a Durable
// Object per key keeps its rows in SQLite. Whoever holds a key can read and clear its reports, nobody else can list keys.

import { CODE } from './duel';
export { DuelLobby, DuelRoom } from './duel';

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  REPORTS?: DurableObjectNamespace;
  /** Duel rooms by invite code, and the one quick-match lobby (worker/duel.ts). */
  DUEL_ROOMS?: DurableObjectNamespace;
  DUEL_LOBBY?: DurableObjectNamespace;
}
interface DurableObjectNamespace { idFromName(name: string): unknown; get(id: unknown): { fetch(request: Request): Promise<Response> } }
interface SqlStorage { exec(query: string, ...bindings: unknown[]): { toArray(): Record<string, unknown>[] } }
interface DurableObjectState { storage: { sql: SqlStorage } }

/** One row's body at most (Durable Object SQLite keeps values under 2 MB). */
const MAX_BODY = 1_950_000;
/** Rows kept per key; the oldest go first. */
const KEEP = 4000;
const KEY = /^[0-9a-f]{32}$/;

const json = (v: unknown, status = 200): Response =>
  new Response(JSON.stringify(v), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const m = url.pathname.match(/^\/api\/report\/([^/]+)(?:\/(\d+))?$/);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    // the Duel: /api/duel/room/<code> and /api/duel/match, both WebSockets
    const room = url.pathname.match(/^\/api\/duel\/room\/([A-Z0-9]+)$/);
    if (room) {
      if (!CODE.test(room[1]!)) return json({ error: 'not a room code' }, 404);
      if (!env.DUEL_ROOMS) return json({ error: 'duels are not set up on this deployment' }, 503);
      return env.DUEL_ROOMS.get(env.DUEL_ROOMS.idFromName(room[1]!)).fetch(request);
    }
    if (url.pathname === '/api/duel/match') {
      if (!env.DUEL_LOBBY) return json({ error: 'duels are not set up on this deployment' }, 503);
      return env.DUEL_LOBBY.get(env.DUEL_LOBBY.idFromName('lobby')).fetch(request);
    }
    if (!m || !KEY.test(m[1]!)) return json({ error: 'not found' }, 404);
    // a preview without the binding still serves the game; reports just aren't kept there
    if (!env.REPORTS) return json({ error: 'reports are not set up on this deployment' }, 503);
    return env.REPORTS.get(env.REPORTS.idFromName(m[1]!)).fetch(request);
  },
};

/** One key's reports. */
export class Reports {
  private readonly sql: SqlStorage;

  constructor(state: DurableObjectState) {
    this.sql = state.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS r (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, kind TEXT NOT NULL, body TEXT NOT NULL)');
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const id = url.pathname.match(/\/(\d+)$/)?.[1];
    if (request.method === 'POST') {
      const text = await request.text();
      if (text.length > MAX_BODY) return json({ error: 'too big' }, 413);
      let kind = 'perf';
      try { const b = JSON.parse(text) as { kind?: unknown }; kind = b.kind === 'note' ? 'note' : 'perf'; } catch { return json({ error: 'not json' }, 400); }
      this.sql.exec('INSERT INTO r (at, kind, body) VALUES (?, ?, ?)', Date.now(), kind, text);
      this.sql.exec('DELETE FROM r WHERE id <= (SELECT id FROM r ORDER BY id DESC LIMIT 1 OFFSET ?)', KEEP);
      return json({ ok: true });
    }
    if (request.method === 'DELETE') {
      this.sql.exec('DELETE FROM r');
      return json({ ok: true });
    }
    if (request.method !== 'GET') return json({ error: 'method' }, 405);
    if (id) {
      const row = this.sql.exec('SELECT id, at, kind, body FROM r WHERE id = ?', Number(id)).toArray()[0];
      return row ? json({ id: row.id, at: row.at, kind: row.kind, body: JSON.parse(String(row.body)) }) : json({ error: 'not found' }, 404);
    }
    // the list leaves out the heavy parts of a note (its picture and save): fetch the row for those
    const rows = this.sql.exec('SELECT id, at, kind, body FROM r ORDER BY id DESC LIMIT 1500').toArray();
    return json(rows.map((row) => {
      const body = JSON.parse(String(row.body)) as Record<string, unknown>;
      if (row.kind === 'note') { body.hasShot = !!body.shot; body.hasSave = !!body.save; delete body.shot; delete body.save; }
      return { id: row.id, at: row.at, kind: row.kind, body };
    }));
  }
}
