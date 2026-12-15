// Author: RAUSHAN KUMAR CHAUDHARY
import type { IncomingMessage, Server } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { engineJson, ref } from './engine.js';
import { bridgeExecTty } from './exec-tty.js';

/**
 * Interactive shell inside any container of the server (Docker page › Terminal):
 * a WebSocket on the agent socket, same frames as the runtime terminal
 * (docker/exec-tty.ts). The API authenticates the person and checks the password step-up.
 */
export const SHELL_PATH = '/v1/docker/container/shell';
const MAX_SESSION_S = 60 * 60;

/** bash where the image has it, else sh; `user` as `docker exec -u` takes it. Pure (tested). */
export function shellExec(user: string | null, cols: number, rows: number) {
  if (user && !/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,31}(:[A-Za-z0-9_][A-Za-z0-9_.-]{0,31})?$/.test(user)) throw new Error('Invalid user');
  return {
    Cmd: ['sh', '-c', 'command -v bash >/dev/null 2>&1 && exec bash; exec sh'],
    Env: ['TERM=xterm-256color', 'COLORTERM=truecolor', `COLUMNS=${cols}`, `LINES=${rows}`],
    ...(user ? { User: user } : {}),
    AttachStdin: true,
    AttachStdout: true,
    AttachStderr: true,
    Tty: true,
  };
}

async function session(ws: WebSocket, url: URL) {
  const fail = (message: string) => {
    ws.send(JSON.stringify({ t: 'error', message }));
    ws.close();
  };
  try {
    const id = ref(url.searchParams.get('id'));
    const cols = Math.min(400, Math.max(20, Number(url.searchParams.get('cols')) || 100));
    const rows = Math.min(200, Math.max(5, Number(url.searchParams.get('rows')) || 30));
    const box = await engineJson<{ State: { Running: boolean } }>('GET', `/containers/${id}/json`);
    if (!box.State.Running) return fail('The container is not running. Start it first.');
    const exec = await engineJson<{ Id: string }>('POST', `/containers/${id}/exec`, shellExec(url.searchParams.get('user'), cols, rows));
    await bridgeExecTty(ws, exec.Id, cols, rows);
    // A forgotten tab must not hold a root shell open for ever.
    const limit = setTimeout(() => fail('The session reached its one hour limit. Open the terminal again to continue.'), MAX_SESSION_S * 1000);
    ws.on('close', () => clearTimeout(limit));
  } catch (e) {
    fail(e instanceof Error ? e.message : String(e));
  }
}

/** Accept shell upgrades on the agent's server (token-checked like every request). */
export function attachContainerShell(server: Server, authorized: (req: IncomingMessage) => boolean) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url ?? '/', 'http://agent');
    if (url.pathname !== SHELL_PATH) return;
    if (!authorized(req)) {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => void session(ws, url));
  });
}
