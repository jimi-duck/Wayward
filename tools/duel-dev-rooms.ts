import type { Plugin } from 'vite';
import { WebSocketServer, type WebSocket } from 'ws';
import { BATTLE_ID } from '../src/content/duel';
import { ArenaCore, ListCore, type Sock } from '../worker/duel';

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
      server.httpServer?.on('upgrade', (req, socket, head) => {
        const m = new URL(req.url ?? '', 'http://x').pathname.match(/^\/api\/duel\/battle\/([a-z0-9]{4,12})$/);
        if (!m) return;
        const b = battle(m[1]!);
        wss.handleUpgrade(req, socket, head, (ws) => {
          const s = wrap(ws);
          ws.on('message', (d) => b.message(s, String(d)));
          ws.on('close', () => b.closed(s));
        });
      });
    },
  };
}
