import type { Plugin } from 'vite';
import { WebSocketServer, type WebSocket } from 'ws';
import { BATTLE_ID } from '../src/content/duel';
import { ArenaCore, ListCore, RACE_SILENT_MS, type Sock } from '../worker/duel';

// `npm run dev` has no Cloudflare: this serves the Duel's battles and their list from the dev server with the same
// rules (worker/duel.ts), so several browser tabs can fly on one machine. Production uses the Durable Objects.

export function duelDevRooms(): Plugin {
  return {
    name: 'duel-dev-battles',
    apply: 'serve',
    configureServer(server) {
      const wss = new WebSocketServer({ noServer: true });
      const battles = new Map<string, ArenaCore>();
      const list = new ListCore();
      const battle = (id: string): ArenaCore => {
        let b = battles.get(id);
        if (!b) { b = new ArenaCore(); battles.set(id, b); }
        return b;
      };
      const wrap = (ws: WebSocket): Sock => ({ send: (d) => ws.send(d), close: (c, r) => ws.close(c, r) });
      setInterval(() => {
        for (const [id, b] of battles) {
          b.sweep();
          list.report(id, b.status());
        }
      }, 1000).unref();
      const send = (res: { setHeader(k: string, v: string): void; end(d: string): void }, v: unknown): void => {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify(v));
      };
      server.middlewares.use('/api/duel/battles', (_req, res) => send(res, list.list()));
      server.middlewares.use('/api/duel/battle/', (req, res) => {
        const id = (req.url ?? '').replace(/^\//, '').split('?')[0]!;
        if (!BATTLE_ID.test(id)) { res.statusCode = 404; send(res, { error: 'not found' }); return; }
        send(res, battle(id).status());
      });
      // the Race's rooms: the same rooms as a two-seat Duel, never on the list
      const races = new Map<string, ArenaCore>();
      // DEV_ROOM_SLOW=n runs the race rooms' clock n times slower, for screenshots on a slow software renderer (a
      // stalled tab is not quit after 5 s)
      const slow = Math.max(1, Number(process.env.DEV_ROOM_SLOW) || 1);
      const raceRoom = (id: string): ArenaCore => {
        let b = races.get(id);
        if (!b) { b = new ArenaCore(slow > 1 ? () => Date.now() / slow : Date.now); b.silentMs = RACE_SILENT_MS; races.set(id, b); }
        return b;
      };
      setInterval(() => { for (const b of races.values()) b.sweep(); }, 1000).unref();
      server.middlewares.use('/api/race/room/', (req, res) => {
        const id = (req.url ?? '').replace(/^\//, '').split('?')[0]!;
        if (!BATTLE_ID.test(id)) { res.statusCode = 404; send(res, { error: 'not found' }); return; }
        send(res, raceRoom(id).status());
      });
      server.httpServer?.on('upgrade', (req, socket, head) => {
        const path = new URL(req.url ?? '', 'http://x').pathname;
        const m = path.match(/^\/api\/duel\/battle\/([a-z0-9]{4,12})$/), r = path.match(/^\/api\/race\/room\/([a-z0-9]{4,12})$/);
        if (!m && !r) return;
        const b = m ? battle(m[1]!) : raceRoom(r![1]!);
        wss.handleUpgrade(req, socket, head, (ws) => {
          const s = wrap(ws);
          ws.on('message', (d) => b.message(s, String(d)));
          ws.on('close', () => b.closed(s));
        });
      });
    },
  };
}
