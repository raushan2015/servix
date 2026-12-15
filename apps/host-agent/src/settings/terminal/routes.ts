// Author: RAUSHAN KUMAR CHAUDHARY
import { appendFile, readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Routes } from '../../http.js';
import { bad, str } from '../../http.js';
import { hostCmd } from '../../host-cmd.js';
import { env } from '../../env.js';
import { createTerminalSession, installTmux, killTerminalSession, terminalSessions } from './sessions.js';

export interface Snippet {
  id: string;
  name: string;
  command: string;
}

const SNIPPETS_FILE = () => join(env.stateDir, 'terminal-snippets.json');
const HISTORY_FILE = () => join(env.stateDir, 'terminal-history.jsonl');

async function loadSnippets(): Promise<Snippet[]> {
  try {
    return JSON.parse(await readFile(SNIPPETS_FILE(), 'utf8')) as Snippet[];
  } catch {
    return [];
  }
}

/** Every command run through the agent's shell exec, newest last. */
export async function terminalHistory(): Promise<{ at: string; command: string; cwd: string }[]> {
  let text = '';
  try {
    text = await readFile(HISTORY_FILE(), 'utf8');
  } catch {
    return [];
  }
  const out: { at: string; command: string; cwd: string }[] = [];
  for (const line of text.split('\n').slice(-200)) {
    if (!line.trim()) continue;
    try {
      out.push(JSON.parse(line) as { at: string; command: string; cwd: string });
    } catch {
      /* skip */
    }
  }
  return out.reverse();
}

/** Called from the /v1/shell/exec route so the history reflects real use. */
export async function recordShellCommand(command: string, cwd: string): Promise<void> {
  await mkdir(env.stateDir, { recursive: true });
  await appendFile(HISTORY_FILE(), `${JSON.stringify({ at: new Date().toISOString(), command, cwd })}\n`);
}

export function terminalRoutes(): Routes {
  return {
    'GET /v1/terminal/sessions': () => terminalSessions(),
    'POST /v1/terminal/sessions': ({ body }) => createTerminalSession(body),
    'POST /v1/terminal/sessions/kill': ({ body }) => killTerminalSession(body),
    'POST /v1/terminal/tmux/install': () => installTmux(),
    'GET /v1/terminal/history': () => terminalHistory(),
    'DELETE /v1/terminal/history': async () => {
      await writeFile(HISTORY_FILE(), '');
      return { ok: true };
    },
    'GET /v1/terminal/snippets': () => loadSnippets(),
    'POST /v1/terminal/snippets': async ({ body }) => {
      const name = str(body.name, 'name', 80);
      const command = str(body.command, 'command', 4096);
      const snippets = await loadSnippets();
      const next = { id: randomUUID().slice(0, 12), name, command };
      await mkdir(env.stateDir, { recursive: true });
      await writeFile(SNIPPETS_FILE(), JSON.stringify([...snippets, next], null, 2));
      return next;
    },
    'POST /v1/terminal/snippets/delete': async ({ body }) => {
      const id = typeof body.id === 'string' ? body.id : '';
      const snippets = await loadSnippets();
      if (!snippets.some((s) => s.id === id)) throw bad('INVALID_INPUT', 'Unknown snippet');
      await writeFile(SNIPPETS_FILE(), JSON.stringify(snippets.filter((s) => s.id !== id), null, 2));
      return { ok: true };
    },
  };
}
