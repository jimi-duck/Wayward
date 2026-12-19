import type { Plugin } from 'vite';
import { WebSocketServer, type WebSocket } from 'ws';
import { CODE, LobbyCore, newCode, RoomCore, type Sock } from '../worker/duel';

// `npm run dev` has no Cloudflare: this serves the Duel's rooms from the dev server with the same rules
// (worker/duel.ts), so two browser tabs can duel on one machine. Production uses the Durable Objects.

export function duelDevRooms(): Plugin {
  return {
    name: 'duel-dev-rooms',
    apply: 'serve',
    configureServer(server) {
      const wss = new WebSocketServer({ noServer: true });
      const rooms = new Map<string, RoomCore>();
      const lobby = new LobbyCore(newCode);
      const wrap = (ws: WebSocket): Sock => ({ send: (d) => ws.send(d), close: (c, r) => ws.close(c, r) });
      const open = new Map<string, number>();
      const roomOf = (code: string): RoomCore => { let r = rooms.get(code); if (!r) rooms.set(code, (r = new RoomCore())); return r; };
      // a room goes once nobody holds a seat and no socket is open (one may be open but not have joined yet)
      setInterval(() => { for (const [code, r] of rooms) { r.sweep(); if (r.empty && !open.get(code)) rooms.delete(code); } }, 1000).unref();
      server.httpServer?.on('upgrade', (req, socket, head) => {
        const path = new URL(req.url ?? '', 'http://x').pathname;
        const room = path.match(/^\/api\/duel\/room\/([A-Z0-9]+)$/);
        if (!room && path !== '/api/duel/match') return;
        if (room && !CODE.test(room[1]!)) { socket.destroy(); return; }
        wss.handleUpgrade(req, socket, head, (ws) => {
          const s = wrap(ws);
          if (room) {
            const code = room[1]!;
            open.set(code, (open.get(code) ?? 0) + 1);
            ws.on('message', (d) => roomOf(code).message(s, String(d)));
            ws.on('close', () => { open.set(code, (open.get(code) ?? 1) - 1); roomOf(code).closed(s); });
          } else {
            lobby.arrive(s);
            ws.on('close', () => lobby.closed(s));
          }
        });
      });
    },
  };
}
