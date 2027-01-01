// ── the game's Worker: the static build, the owner's performance reports (docs/PERF.md "Reports from real devices")
// and the Duel's rooms (worker/duel.ts) ──
// Everything is the static game (`dist/`, the ASSETS binding) except /api/* and /race/*, which only this file answers (wrangler.jsonc
// run_worker_first). A report is filed under a random 32-hex key made on the device (src/ui/telemetry.ts); a Durable
// Object per key keeps its rows in SQLite. Whoever holds a key can read and clear its reports, nobody else can list keys.

export { DuelRoom } from './duel';

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  REPORTS?: DurableObjectNamespace;
  /** The Duel's battles (worker/duel.ts): a Durable Object a battle ("b:<id>"), one for the list ("list"), one a race
   *  room ("r:<id>"). */
  DUEL_ROOMS?: DurableObjectNamespace;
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
    // Wayward Race lives at /race: /race/ and anything under it go there (the page's files are relative to the root)
    if (url.pathname.startsWith('/race/')) return Response.redirect(new URL(`/race${url.search}`, url).href, 301);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    // the Duel: the list of open battles, and each battle (a WebSocket takes a seat, a plain GET says who is in)
    const battle = url.pathname.match(/^\/api\/duel\/battle\/([a-z0-9]{4,12})$/);
    if (url.pathname === '/api/duel/battles' || battle || url.pathname === '/api/duel/arena') {
      if (!env.DUEL_ROOMS) return json({ error: 'duels are not set up on this deployment' }, 503);
      const ns = env.DUEL_ROOMS;
      if (url.pathname === '/api/duel/battles') return ns.get(ns.idFromName('list')).fetch(new Request(new URL('/api/duel/list', url), { method: 'GET' }));
      return ns.get(ns.idFromName(battle ? `b:${battle[1]}` : 'arena')).fetch(request);
    }
    // the Race's rooms (docs/RACE.md "Online"): the same rooms as a two-seat Duel, at their own address, never listed
    const race = url.pathname.match(/^\/api\/race\/room\/([a-z0-9]{4,12})$/);
    if (race) {
      if (!env.DUEL_ROOMS) return json({ error: 'races are not set up on this deployment' }, 503);
      return env.DUEL_ROOMS.get(env.DUEL_ROOMS.idFromName(`r:${race[1]}`)).fetch(request);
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
