// Author: RAUSHAN KUMAR CHAUDHARY
import { request, type IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import type { WebSocket } from 'ws';
import { env } from '../env.js';
import { engine, engineJson } from './engine.js';

/**
 * Join a WebSocket to the terminal of a Docker exec that was created with
 * Tty + AttachStdin. Frames: output = binary; input = JSON {t:'in',d} |
 * {t:'resize',cols,rows}; at the end JSON {t:'exit',code}, then the socket closes.
 */
export async function bridgeExecTty(ws: WebSocket, execId: string, cols: number, rows: number): Promise<void> {
  // Docker hands the exec's TTY over as a raw stream after an HTTP upgrade.
  const tty = await new Promise<Duplex>((resolve, reject) => {
    const payload = JSON.stringify({ Detach: false, Tty: true, ConsoleSize: [rows, cols] });
    const req = request({ socketPath: env.dockerSocket, method: 'POST', path: `/exec/${execId}/start`, headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload), connection: 'Upgrade', upgrade: 'tcp' } });
    req.on('upgrade', (_res: IncomingMessage, sock: Duplex, head: Buffer) => {
      if (head.length) ws.send(head);
      resolve(sock);
    });
    req.on('response', (res) => reject(new Error(`Docker refused the terminal (HTTP ${res.statusCode})`)));
    req.on('error', reject);
    req.end(payload);
  });
  const resize = (c: number, r: number) => void engine('POST', `/exec/${execId}/resize?h=${Math.max(5, Math.min(200, r))}&w=${Math.max(20, Math.min(400, c))}`).catch(() => undefined);

  tty.on('data', (d: Buffer) => ws.readyState === ws.OPEN && ws.send(d));
  tty.on('close', () => {
    void engineJson<{ ExitCode: number | null }>('GET', `/exec/${execId}/json`)
      .then((i) => ws.readyState === ws.OPEN && ws.send(JSON.stringify({ t: 'exit', code: i.ExitCode })))
      .catch(() => undefined)
      .finally(() => ws.close());
  });
  ws.on('message', (raw) => {
    try {
      const m = JSON.parse(raw.toString()) as { t: string; d?: string; cols?: number; rows?: number };
      if (m.t === 'in' && typeof m.d === 'string') tty.write(m.d);
      else if (m.t === 'resize') resize(Number(m.cols), Number(m.rows));
    } catch {
      /* ignore malformed frames */
    }
  });
  ws.on('close', () => tty.destroy());
}
