import type { Plugin } from 'vite';
import { WebSocketServer, type WebSocket } from 'ws';
import { ArenaCore, type Sock } from '../worker/duel';

// `npm run dev` has no Cloudflare: this serves the Duel's arena from the dev server with the same rules
// (worker/duel.ts), so several browser tabs can fly in it on one machine. Production uses the Durable Object.

export function duelDevRooms(): Plugin {
  return {
    name: 'duel-dev-arena',
    apply: 'serve',
    configureServer(server) {
      const wss = new WebSocketServer({ noServer: true });
      const arena = new ArenaCore();
      const wrap = (ws: WebSocket): Sock => ({ send: (d) => ws.send(d), close: (c, r) => ws.close(c, r) });
      setInterval(() => arena.sweep(), 1000).unref();
      // a plain GET: how many are in
      server.middlewares.use('/api/duel/arena', (_req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify(arena.status()));
      });
      server.httpServer?.on('upgrade', (req, socket, head) => {
        if (new URL(req.url ?? '', 'http://x').pathname !== '/api/duel/arena') return;
        wss.handleUpgrade(req, socket, head, (ws) => {
          const s = wrap(ws);
          ws.on('message', (d) => arena.message(s, String(d)));
          ws.on('close', () => arena.closed(s));
        });
      });
    },
  };
}
