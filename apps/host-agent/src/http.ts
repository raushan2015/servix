// Author: RAUSHAN KUMAR CHAUDHARY
import type { IncomingMessage, ServerResponse } from 'node:http';

/** A request the agent can answer. `body` is parsed JSON for JSON requests; raw streams stay on `req`. */
export interface Ctx {
  req: IncomingMessage;
  res: ServerResponse;
  url: URL;
  body: Record<string, unknown>;
}

export type Handler = (ctx: Ctx) => Promise<unknown>;

/** Thrown by handlers for a clean 4xx with a message the API passes on. */
export class AgentError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const bad = (code: string, message: string) => new AgentError(400, code, message);
export const notFound = (what: string) => new AgentError(404, 'NOT_FOUND', `${what} not found`);

/** Marker: the handler already wrote the response (streams). */
export const STREAMED = Symbol('streamed');

export function send(res: ServerResponse, status: number, body: unknown) {
  if (res.headersSent) return;
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

export async function readJson(req: IncomingMessage, limit = 2 * 1024 * 1024): Promise<Record<string, unknown>> {
  if (!(req.headers['content-type'] ?? '').includes('application/json')) return {};
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > limit) throw bad('BODY_TOO_LARGE', 'Request body too large');
    chunks.push(c as Buffer);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? (JSON.parse(text) as Record<string, unknown>) : {};
}

/** Route table: "METHOD /path" → handler. Paths are exact; parameters travel in the query string or body. */
export type Routes = Record<string, Handler>;

export const str = (v: unknown, name: string, max = 4096): string => {
  if (typeof v !== 'string' || !v.length || v.length > max) throw bad('INVALID_INPUT', `"${name}" is required`);
  return v;
};
