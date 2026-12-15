// Author: RAUSHAN KUMAR CHAUDHARY
import { SERVER_MCP } from '@servix/ai';
import type { Target } from './target.js';

/** A tool as the API hands it over with the run (name, what it does, JSON Schema of its arguments). */
export interface RelayTool {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

/** A tool call that waits for the API's answer. */
export interface RelayCall {
  key: string;
  name: string;
  args: Record<string, unknown>;
}

export interface ServerRelay {
  /** Calls the CLI made that nobody has answered yet. */
  pending(): RelayCall[];
  /** The API's answer to one call; false when the call is not waiting (any more). */
  answer(key: string, text: string, isError: boolean): Promise<boolean>;
  stop(): Promise<void>;
}

const q = (v: string) => `'${v.replace(/'/g, `'\\''`)}'`;
const KEY = /^[0-9]{1,10}-[0-9]{1,10}$/;
const PROTOCOL = '2025-06-18';

/**
 * The other end of the "servix" MCP server of a run (packages/ai/src/server-mcp.ts). The CLI's messages arrive
 * as lines of the run's inbox file, which is followed for as long as the run lasts. The protocol itself is
 * answered here (hello, the list of tools); a tool call is kept until the API, which reads the pending calls
 * with the run's output, sends its result — the API decides what a call may do, never this program.
 */
export async function startServerRelay(target: Target, runId: string, tools: RelayTool[], maxSeconds: number, log: (s: string) => void, runUser?: string): Promise<ServerRelay | null> {
  const safeUser = runUser && /^[a-z_][a-z0-9_-]{0,31}$/.test(runUser) ? runUser : null;
  const grantFile = (path: string) =>
    safeUser ? `&& (id -u ${q(safeUser)} >/dev/null 2>&1 && chown ${q(safeUser)} ${q(path)} && chmod 600 ${q(path)} || true)` : '';
  const base = SERVER_MCP.base(runId);
  const inbox = `${base}.mcp-in`;
  const pidFile = `${base}.mcp-pid`;
  const made = await target.exec(`: > ${q(inbox)} ${grantFile(inbox)}`, { timeoutMs: 10_000 });
  if (made.code !== 0) {
    log(`[servix] the server tools could not be set up: ${made.output.trim().slice(-200)}`);
    return null;
  }
  const waiting = new Map<string, { rpcId: unknown; name: string; args: Record<string, unknown> }>();
  let stopped = false;

  const send = async (key: string, message: unknown) => {
    const out = `${base}.mcp-out.${key}`;
    const body = message === null ? `: > ${q(`${out}.tmp`)}` : `{ printf '%s' '${Buffer.from(JSON.stringify(message), 'utf8').toString('base64')}' | base64 -d; echo; } > ${q(`${out}.tmp`)}`;
    // Written under another name first: the program must never read half an answer.
    await target.exec(`${body} ${grantFile(`${out}.tmp`)} && mv ${q(`${out}.tmp`)} ${q(out)}`, { timeoutMs: 20_000 }).catch(() => undefined);
  };

  const handle = (key: string, raw: string) => {
    let m: { id?: unknown; method?: unknown; params?: { name?: unknown; arguments?: unknown; protocolVersion?: unknown } };
    try {
      m = JSON.parse(raw) as typeof m;
    } catch {
      return void send(key, null);
    }
    // No id: a notification, or the CLI's answer to something — nothing goes back.
    if (m.id === undefined || m.id === null || typeof m.method !== 'string') return void send(key, null);
    const result = (r: unknown) => void send(key, { jsonrpc: '2.0', id: m.id, result: r });
    switch (m.method) {
      case 'initialize':
        return result({ protocolVersion: typeof m.params?.protocolVersion === 'string' ? m.params.protocolVersion : PROTOCOL, capabilities: { tools: {} }, serverInfo: { name: 'servix', version: '1.0.0' } });
      case 'ping':
        return result({});
      case 'tools/list':
        return result({ tools: tools.map((t) => ({ name: t.name, description: t.description, inputSchema: t.parameters })) });
      case 'tools/call': {
        const name = typeof m.params?.name === 'string' ? m.params.name : '';
        if (!tools.some((t) => t.name === name)) return result({ content: [{ type: 'text', text: `Error: there is no tool named ${name || '(empty)'}.` }], isError: true });
        const args = m.params?.arguments && typeof m.params.arguments === 'object' ? (m.params.arguments as Record<string, unknown>) : {};
        waiting.set(key, { rpcId: m.id, name, args });
        return;
      }
      default:
        return void send(key, { jsonrpc: '2.0', id: m.id, error: { code: -32601, message: `Method not found: ${m.method}` } });
    }
  };

  let partial = '';
  // $$ is the shell that `exec`s tail, so the file holds tail's own pid (to end it with the run).
  void target
    .exec(`echo $$ > ${q(pidFile)}; exec tail -n +1 -f ${q(inbox)}`, {
      timeoutMs: (maxSeconds + 300) * 1000,
      onOutput: (chunk) => {
        if (stopped) return;
        const parts = (partial + chunk).split('\n');
        partial = parts.pop() ?? '';
        for (const p of parts) {
          const tab = p.indexOf('\t');
          const key = tab > 0 ? p.slice(0, tab) : '';
          if (KEY.test(key)) handle(key, p.slice(tab + 1));
        }
      },
    })
    .catch(() => undefined);

  return {
    pending: () => [...waiting].map(([key, c]) => ({ key, name: c.name, args: c.args })),
    async answer(key, text, isError) {
      const call = waiting.get(key);
      if (!call) return false;
      waiting.delete(key);
      await send(key, { jsonrpc: '2.0', id: call.rpcId, result: { content: [{ type: 'text', text }], isError } });
      return true;
    },
    async stop() {
      stopped = true;
      waiting.clear();
      await target.exec(`kill $(cat ${q(pidFile)} 2>/dev/null) 2>/dev/null; rm -f ${q(pidFile)} ${q(inbox)} ${q(base)}.mcp-out.*; true`, { timeoutMs: 15_000 }).catch(() => undefined);
    },
  };
}
