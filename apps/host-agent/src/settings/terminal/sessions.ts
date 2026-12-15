// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostTask, TerminalSessions } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { bad } from '../../http.js';
import { installPackages } from '../install-package.js';

/**
 * Settings › Terminal › Connections: the server's own shell and every tmux session on it. A tmux session goes on
 * running when the page is closed; the terminal attaches to it again (runtime/terminal.ts, mode=tmux).
 */

/** What a session may be called: tmux's own rules, kept to what is safe on a command line. */
export const SESSION_NAME = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,39}$/;
const sessionName = (v: unknown): string => {
  if (typeof v !== 'string' || !SESSION_NAME.test(v)) throw bad('INVALID_INPUT', 'A session name is up to 40 letters, digits, dots, dashes and underscores');
  return v;
};

/** GET /v1/terminal/sessions */
export async function terminalSessions(): Promise<TerminalSessions> {
  const [name, fqdn, tmux] = await Promise.all([
    hostCmd(['hostname']).then((r) => r.out.trim() || 'server'),
    hostCmd(['hostname', '-f']).then((r) => r.out.trim()),
    hostCmd(['sh', '-c', 'command -v tmux']).then((r) => r.code === 0),
  ]);
  const host = { name, fqdn: fqdn || name };
  if (!tmux) return { host, tmux: false, sessions: [] };
  // No server running yet answers "no server running" with an error: that is no sessions.
  // The name last: it may hold spaces, and tmux shows a tab as "_".
  const r = await hostCmd(['tmux', 'list-sessions', '-F', '#{session_windows} #{session_attached} #{session_created} #{session_activity} #{session_name}'], 10_000);
  const sessions = r.code !== 0
    ? []
    : r.out
        .split('\n')
        .filter(Boolean)
        .map((line) => {
          const [windows = '0', attached = '0', created = '0', activity = '0', ...n] = line.split(' ');
          return { name: n.join(' '), windows: Number(windows), attached: Number(attached), createdAt: new Date(Number(created) * 1000).toISOString(), activityAt: new Date(Number(activity) * 1000).toISOString() };
        })
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return { host, tmux: true, sessions };
}

/** POST /v1/terminal/sessions — a new detached session (named session-1, -2… when no name is given). */
export async function createTerminalSession(body: Record<string, unknown>): Promise<{ name: string }> {
  const now = await terminalSessions();
  if (!now.tmux) throw bad('TMUX_MISSING', 'tmux is not installed on this server');
  const taken = new Set(now.sessions.map((s) => s.name));
  let name = typeof body.name === 'string' && body.name.trim() ? sessionName(body.name.trim()) : '';
  if (name && taken.has(name)) throw bad('ALREADY_EXISTS', `A session named ${name} is already running`);
  for (let i = 1; !name; i++) if (!taken.has(`session-${i}`)) name = `session-${i}`;
  const r = await hostCmd(['sh', '-c', 'cd "$HOME" 2>/dev/null || cd /; exec tmux new-session -d -s "$1"', 'sh', name], 10_000);
  if (r.code !== 0) throw bad('TMUX_FAILED', r.out.trim() || 'tmux could not start the session');
  return { name };
}

/** POST /v1/terminal/sessions/kill — end a session and everything running in it. */
export async function killTerminalSession(body: Record<string, unknown>): Promise<{ ok: true }> {
  const name = sessionName(body.name);
  const r = await hostCmd(['tmux', 'kill-session', '-t', `=${name}`], 10_000);
  if (r.code !== 0) throw bad('NOT_FOUND', `No session named ${name}`);
  return { ok: true };
}

/** POST /v1/terminal/tmux/install — tmux from the server's package manager (the page follows the task). */
export function installTmux(): Promise<HostTask> {
  return installPackages('Install tmux', { default: ['tmux'] });
}
