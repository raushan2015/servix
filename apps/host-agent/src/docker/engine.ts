// Author: RAUSHAN KUMAR CHAUDHARY
import { request } from 'node:http';
import { env } from '../env.js';
import { AgentError } from '../http.js';

export interface EngineResponse {
  status: number;
  body: Buffer;
}

/** One call to the Docker Engine API over the Unix socket. */
export function engine(method: string, path: string, body?: unknown, timeoutMs = 30_000, headers: Record<string, string> = {}): Promise<EngineResponse> {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
    const req = request(
      {
        socketPath: env.dockerSocket,
        path,
        method,
        timeout: timeoutMs,
        headers: { ...headers, ...(payload ? { 'content-type': 'application/json', 'content-length': payload.length } : {}) },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.once('error', () => reject(new AgentError(502, 'DOCKER_UNAVAILABLE', 'Docker Engine response interrupted')));
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => resolve({ status: res.statusCode ?? 500, body: Buffer.concat(chunks) }));
      },
    );
    req.on('timeout', () => req.destroy(new Error('Docker Engine timed out')));
    req.on('error', (e) => reject(new AgentError(502, 'DOCKER_UNAVAILABLE', `Docker Engine: ${e.message}`)));
    if (payload) req.write(payload);
    req.end();
  });
}

/**
 * A call whose answer is a stream (an image pull's progress): each chunk goes to onChunk as it arrives. Resolves with
 * the status once the answer is complete.
 */
export function engineStream(method: string, path: string, onChunk: (c: Buffer) => void, timeoutMs = 30 * 60_000, headers: Record<string, string> = {}): Promise<number> {
  return new Promise((resolve, reject) => {
    const req = request({ socketPath: env.dockerSocket, path, method, timeout: timeoutMs, headers }, (res) => {
      res.on('data', onChunk);
      res.on('end', () => resolve(res.statusCode ?? 500));
    });
    req.on('timeout', () => req.destroy(new Error('Docker Engine timed out')));
    req.on('error', (e) => reject(new AgentError(502, 'DOCKER_UNAVAILABLE', `Docker Engine: ${e.message}`)));
    req.end();
  });
}

/** Docker's error answer ({"message": "…"}) as an error people can read. */
export function engineError(r: EngineResponse): AgentError {
  const text = r.body.toString('utf8');
  let message = text;
  try {
    message = (JSON.parse(text) as { message?: string }).message ?? text;
  } catch {
    /* plain text */
  }
  return new AgentError(r.status === 404 ? 404 : r.status === 409 ? 409 : 400, 'DOCKER_ERROR', message.trim() || `Docker answered ${r.status}`);
}

/** JSON call that throws a readable error for non-2xx answers. */
export async function engineJson<T>(method: string, path: string, body?: unknown, timeoutMs?: number): Promise<T> {
  const r = await engine(method, path, body, timeoutMs);
  if (r.status >= 300) throw engineError(r);
  const text = r.body.toString('utf8');
  return (text ? JSON.parse(text) : null) as T;
}

/** Docker's multiplexed stdout/stderr stream (non-TTY) → plain text. */
export function demux(buf: Buffer): string {
  let out = '';
  let i = 0;
  // Frames: [stream(1) 0 0 0 size(4 BE)] payload
  while (i + 8 <= buf.length && buf[1 + i] === 0 && buf[2 + i] === 0 && buf[3 + i] === 0 && (buf[i]! <= 2)) {
    const size = buf.readUInt32BE(i + 4);
    out += buf.subarray(i + 8, i + 8 + size).toString('utf8');
    i += 8 + size;
  }
  return i === 0 ? buf.toString('utf8') : out + buf.subarray(i).toString('utf8');
}

/** Container ids/names as Docker accepts them — nothing that could alter the URL. */
export const ref = (v: unknown): string => {
  if (typeof v !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(v)) throw new AgentError(400, 'INVALID_INPUT', 'Invalid container/volume/network reference');
  return encodeURIComponent(v);
};

/** Image references: registry/name:tag@digest. */
export const imageRef = (v: unknown): string => {
  if (typeof v !== 'string' || !/^[a-z0-9][a-z0-9._/:@-]{0,254}$/i.test(v)) throw new AgentError(400, 'INVALID_INPUT', 'Invalid image reference');
  return v;
};
