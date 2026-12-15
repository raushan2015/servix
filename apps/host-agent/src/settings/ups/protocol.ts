// Author: RAUSHAN KUMAR CHAUDHARY
import { createConnection } from 'node:net';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { AgentError } from '../../http.js';

export interface NutTarget {
  host: string;
  port: number;
  upsName: string;
}
const quote = (s: string) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
export function tokens(line: string): string[] {
  return [...line.matchAll(/"((?:\\.|[^"\\])*)"|(\S+)/g)].map((m) =>
    (m[1] ?? m[2] ?? '').replace(/\\(["\\])/g, '$1'),
  );
}

/** One bounded NUT session. Secrets travel on the connection, never in argv or logs. */
async function session<T>(
  target: Pick<NutTarget, 'host' | 'port'>,
  run: (request: (command: string, list?: boolean) => Promise<string[][]>) => Promise<T>,
): Promise<T> {
  const socket = createConnection({ host: target.host, port: target.port });
  const lines = createInterface({ input: socket, crlfDelay: Infinity });
  const iterator = lines[Symbol.asyncIterator]();
  const timer = setTimeout(() => socket.destroy(new Error('NUT request timed out')), 8000);
  // Keep transport failures out of public errors (which may otherwise contain secrets).
  socket.on('error', () => lines.close());
  let bytes = 0;
  socket.on('data', (chunk) => {
    bytes += chunk.length;
    if (bytes > 1024 * 1024) socket.destroy(new Error('NUT response too large'));
  });
  try {
    await once(socket, 'connect');
    const request = async (command: string, list = false) => {
      if (/[\r\n\0]/.test(command)) throw new Error('Invalid NUT request');
      socket.write(`${command}\n`);
      const result: string[][] = [];
      let begun = false;
      for (;;) {
        const next = await iterator.next();
        if (next.done) throw new Error('NUT connection closed or timed out');
        const row = tokens(next.value);
        if (row[0] === 'ERR') throw new Error(`NUT ${row[1] ?? 'request rejected'}`);
        if (!list) return [row];
        if (!begun) {
          if (next.value !== `BEGIN ${command}`) throw new Error('Invalid NUT list response');
          begun = true;
        } else if (next.value === `END ${command}`) return result;
        else result.push(row);
      }
    };
    return await run(request);
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    // Only expose known protocol codes; never echo arbitrary server responses.
    const code = /^NUT ([A-Z_-]+)$/.exec(message)?.[1];
    throw new AgentError(
      422,
      'UPS_CONNECTION_FAILED',
      code
        ? `NUT: ${code}`
        : 'Unable to communicate with the NUT server. Check its address, port and service.',
    );
  } finally {
    clearTimeout(timer);
    lines.close();
    socket.destroy();
  }
}
export async function listUps(target: Pick<NutTarget, 'host' | 'port'>) {
  return session(target, async (request) =>
    (await request('LIST UPS', true))
      .filter((r) => r[0] === 'UPS' && /^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,63}$/.test(r[1] ?? ''))
      .map((r) => ({ upsName: r[1]!, description: r[2] || r[1]! })),
  );
}
export async function readUps(target: NutTarget) {
  return session(target, async (request) => {
    const rows = await request(`LIST VAR ${target.upsName}`, true);
    const variables = Object.fromEntries(
      rows
        .filter((r) => r[0] === 'VAR' && r[1] === target.upsName && r.length >= 4)
        .map((r) => [r[2]!, r[3]!]),
    );
    const commands = await request(`LIST CMD ${target.upsName}`, true).catch(() => []);
    return {
      variables,
      commands: commands
        .filter((r) => r[0] === 'CMD' && r[1] === target.upsName)
        .map((r) => r[2]!)
        .filter((s) => /^[a-zA-Z0-9_.-]+$/.test(s)),
    };
  });
}
export async function sendCommand(
  target: NutTarget,
  username: string,
  password: string,
  command: string,
) {
  return session(target, async (request) => {
    for (const line of [
      `USERNAME ${quote(username)}`,
      `PASSWORD ${quote(password)}`,
      `INSTCMD ${target.upsName} ${command}`,
    ]) {
      const response = await request(line);
      if (response[0]?.[0] !== 'OK') throw new Error('NUT command rejected');
    }
  });
}
