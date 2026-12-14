// Tiny WebSocket relay for the gacha lamp.
// The iPhone inside the drum and the demo page on the exhibition computer join the same
// room; every text message from one client is passed to all the others in that room.
//   wss://<worker>/ws?room=<name>&role=phone|screen
// GET /health answers "ok". Free-plan friendly: SQLite Durable Object + hibernation API.

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/health') return new Response('ok', { headers: cors() });
    if (url.pathname !== '/ws') return new Response('gacha relay', { headers: cors() });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 });
    const room = (url.searchParams.get('room') || 'dpfinal').slice(0, 64);
    return env.ROOM.get(env.ROOM.idFromName(room)).fetch(req);
  },
};

function cors() { return { 'Access-Control-Allow-Origin': '*' }; }

export class Room {
  constructor(ctx) { this.ctx = ctx; }

  async fetch(req) {
    const role = new URL(req.url).searchParams.get('role') === 'phone' ? 'phone' : 'screen';
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server, [role]);
    server.serializeAttachment({ role });
    this.broadcast(server, JSON.stringify({ t: 'peers', ...this.counts() }), true);
    return new Response(null, { status: 101, webSocket: client });
  }

  counts() {
    return { phones: this.ctx.getWebSockets('phone').length, screens: this.ctx.getWebSockets('screen').length };
  }

  // Send to everyone except `from` (or to everyone, including `from`, when `all` is true).
  broadcast(from, msg, all = false) {
    for (const ws of this.ctx.getWebSockets()) {
      if (!all && ws === from) continue;
      try { ws.send(msg); } catch (e) {}
    }
  }

  async webSocketMessage(ws, msg) {
    if (typeof msg !== 'string' || msg.length > 2000) return;
    if (msg === 'ping') { ws.send('pong'); return; }
    this.broadcast(ws, msg);
  }

  async webSocketClose(ws) {
    try { ws.close(); } catch (e) {}
    this.broadcast(ws, JSON.stringify({ t: 'peers', ...this.counts() }));
  }

  async webSocketError(ws) { this.webSocketClose(ws); }
}
