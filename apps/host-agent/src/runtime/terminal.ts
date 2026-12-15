// Author: RAUSHAN KUMAR CHAUDHARY
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import type { IncomingMessage, Server } from 'node:http';
import { cliTool } from '@servix/ai';
import { WebSocketServer, type WebSocket } from 'ws';
import { SHELL_PATH } from '../docker/shell.js';
import { hostCmd } from '../host-cmd.js';
import { SESSION_NAME } from '../settings/terminal/sessions.js';
import { server as where } from './detect.js';
import { runtimeEnv } from './paths.js';

/**
 * Interactive terminal for the agent CLIs on the server: `mode=login` runs one CLI's own sign-in, `mode=tool`
 * opens the CLI itself, `mode=shell` a login shell with all of them on its PATH. WebSocket on the agent socket;
 * the API authenticates the person. Frames: output = binary; input = JSON {t:'in',d};
 * control from here = JSON {t:'exit',code} | {t:'error',message}.
 */
const MAX_SESSION_S = 8 * 3600;
const q = (v: string) => `'${v.replace(/'/g, `'\\''`)}'`;

function command(mode: string | null, toolKey: string | null, tmux: string | null): { argv: string[]; env: Record<string, string> } {
  if (mode === 'shell') return { argv: ['sh', '-c', 'exec bash -l || exec sh -l'], env: {} };
  // A tmux session of the server: attached to, or made when there is none of that name. It outlives the terminal.
  if (mode === 'tmux') {
    if (!tmux || !SESSION_NAME.test(tmux)) throw new Error('Unknown tmux session');
    return { argv: ['tmux', 'new-session', '-A', '-s', tmux], env: {} };
  }
  const tool = toolKey ? cliTool(toolKey) : undefined;
  if (!tool || (mode !== 'login' && mode !== 'tool')) throw new Error('Unknown terminal mode or tool');
  if (mode === 'tool') return { argv: tool.commands.open ?? [tool.binary], env: {} };
  if (!tool.commands.login) throw new Error(`${tool.name} has no sign-in`);
  return { argv: tool.commands.login, env: tool.loginEnv ?? {} };
}

/** `script` gives the command a real TTY inside the host's namespaces. The size is fixed at start (no resize over pipes). */
async function session(ws: WebSocket, url: URL) {
  try {
    const { argv, env } = command(url.searchParams.get('mode'), url.searchParams.get('tool'), url.searchParams.get('session'));
    const cols = Math.min(400, Math.max(20, Number(url.searchParams.get('cols') ?? 100)));
    const rows = Math.min(200, Math.max(5, Number(url.searchParams.get('rows') ?? 30)));
    const maxSeconds = Math.min(MAX_SESSION_S, Math.max(30, Number(url.searchParams.get('maxSeconds') ?? MAX_SESSION_S)));
    const { home, d } = await where();
    const vars = { ...runtimeEnv(d.toolsDir, home), TERM: 'xterm-256color', COLORTERM: 'truecolor', ...env };
    // In a terminal the person is there: the tool may update itself as it would anywhere.
    delete (vars as Record<string, string>).DISABLE_AUTOUPDATER;
    // tmux: the terminal this client runs on is written down, to detach just this client when the page goes (below).
    const ttyFile = url.searchParams.get('mode') === 'tmux' ? `/tmp/servix-tmux-client-${randomBytes(6).toString('hex')}` : null;
    const inner = `stty cols ${cols} rows ${rows} 2>/dev/null; ${ttyFile ? `tty > ${ttyFile} 2>/dev/null; ` : ''}mkdir -p "$HOME"; cd "$HOME"; exec timeout -s HUP -k 10 ${maxSeconds} ${argv.map(q).join(' ')}`;
    const child = spawn('nsenter', ['-t', '1', '-m', '-u', '-i', '-n', '-p', '--', 'script', '-q', '-f', '-e', '-c', inner, '/dev/null'], { env: vars });
    child.stdout.on('data', (c: Buffer) => ws.readyState === ws.OPEN && ws.send(c));
    child.stderr.on('data', (c: Buffer) => ws.readyState === ws.OPEN && ws.send(c));
    child.on('close', (code) => {
      if (ttyFile) void hostCmd(['rm', '-f', ttyFile]);
      if (ws.readyState === ws.OPEN) ws.send(JSON.stringify({ t: 'exit', code }));
      ws.close();
    });
    ws.on('message', (raw) => {
      try {
        const m = JSON.parse(raw.toString()) as { t: string; d?: string };
        if (m.t === 'in' && typeof m.d === 'string') child.stdin.write(m.d);
      } catch {
        /* ignore malformed frames */
      }
    });
    ws.on('close', () => {
      if (!ttyFile) return void child.kill('SIGTERM');
      // Ended as it is, `script` would pass the end of its input on as Ctrl+D, and the shell of the tmux session would
      // end with it. The client is detached first; the session goes on running.
      void hostCmd(['sh', '-c', 't=$(cat "$1" 2>/dev/null) && [ -n "$t" ] && tmux detach-client -t "$t"; rm -f "$1"', 'sh', ttyFile], 10_000).finally(() => setTimeout(() => child.kill('SIGTERM'), 500));
    });
  } catch (e) {
    ws.send(JSON.stringify({ t: 'error', message: e instanceof Error ? e.message : String(e) }));
    ws.close();
  }
}

/** Accept terminal upgrades on the agent's server (token-checked like every request). */
export function attachTerminal(server: Server, authorized: (req: IncomingMessage) => boolean) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url ?? '/', 'http://agent');
    // The VM console and the container shell have their own upgrade handlers (vm/console-relay.ts, docker/shell.ts).
    if (url.pathname === '/v1/vms/console' || url.pathname === SHELL_PATH) return;
    if (url.pathname !== '/v1/runtime/terminal' || !authorized(req)) {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => void session(ws, url));
  });
}
