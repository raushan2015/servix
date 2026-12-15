// Author: RAUSHAN KUMAR CHAUDHARY
import type { IncomingMessage, Server } from 'node:http';
import { connect } from 'node:net';
import { WebSocketServer, type WebSocket } from 'ws';
import { virsh, vmName } from './virsh.js';

/**
 * Live console of a VM: a WebSocket on the agent socket carrying the VM's VNC
 * (RFB) stream as binary frames, both ways. The browser's noVNC speaks RFB;
 * the API authenticates the person and relays to here. VNC itself stays bound
 * to the server's loopback address — nothing new listens on the network.
 */
const PATH = '/v1/vms/console';

/** "127.0.0.1:1" / ":0" (virsh vncdisplay) → TCP port. Pure (tested). */
export function vncPort(display: string): number | null {
  const m = /:(\d+)\s*$/.exec(display.trim());
  if (!m) return null;
  const n = Number(m[1]);
  // A display number, or (rarely) the port itself.
  return n < 5900 ? 5900 + n : n;
}

async function relay(ws: WebSocket, url: URL) {
  const fail = (code: number, reason: string) => ws.close(code, reason.slice(0, 120));
  try {
    const name = vmName(url.searchParams.get('name'));
    const display = await virsh(['vncdisplay', name], 10_000).catch(() => '');
    const port = vncPort(display);
    if (!port) return fail(4404, 'This VM has no display to connect to. Start it first.');
    const tcp = connect({ host: '127.0.0.1', port });
    tcp.setNoDelay(true);
    tcp.on('data', (d) => ws.readyState === ws.OPEN && ws.send(d, { binary: true }));
    tcp.on('error', () => fail(4502, 'The VM display closed the connection'));
    tcp.on('close', () => ws.readyState === ws.OPEN && ws.close(1000, 'Display closed'));
    ws.on('message', (data) => {
      if (!tcp.writable) return;
      tcp.write(Array.isArray(data) ? Buffer.concat(data) : Buffer.isBuffer(data) ? data : Buffer.from(data));
    });
    ws.on('close', () => tcp.destroy());
    ws.on('error', () => tcp.destroy());
  } catch (e) {
    fail(4400, e instanceof Error ? e.message : 'Console failed');
  }
}

/** Accept console upgrades on the agent's server (token-checked like every request). */
export function attachVmConsole(server: Server, authorized: (req: IncomingMessage) => boolean) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4 * 1024 * 1024 });
  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url ?? '/', 'http://agent');
    if (url.pathname !== PATH) return;
    if (!authorized(req)) {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => void relay(ws, url));
  });
}
