// Author: RAUSHAN KUMAR CHAUDHARY
import { request, type IncomingMessage } from 'node:http';
import { Inject, Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ENV, type Env } from '../../config/env.js';
import { problem } from '../errors/problem.js';

/**
 * Talks to apps/host-agent over its Unix socket (never TCP). The API itself
 * has no host access; everything about the server goes through here.
 */
@Injectable()
export class HostAgentClient {
  constructor(@Inject(ENV) private readonly env: Env) {}

  get configured(): boolean {
    return this.env.HOST_AGENT_TOKEN.length >= 24;
  }

  get<T>(path: string, timeoutMs = 15_000): Promise<T> {
    return this.json<T>('GET', path, undefined, timeoutMs);
  }

  post<T>(path: string, body?: unknown, timeoutMs = 60_000): Promise<T> {
    return this.json<T>('POST', path, body ?? {}, timeoutMs);
  }

  private open(method: string, path: string, timeoutMs: number, headers: Record<string, string | number> = {}) {
    if (!this.configured) throw problem(503, 'HOST_AGENT_NOT_CONFIGURED', 'The host agent is not installed. Set HOST_AGENT_TOKEN and start apps/host-agent.');
    return request({ socketPath: this.env.HOST_AGENT_SOCKET, path, method, timeout: timeoutMs, headers: { authorization: `Bearer ${this.env.HOST_AGENT_TOKEN}`, ...headers } });
  }

  /** Agent errors arrive as { code, message } — pass them on as problem+json. */
  private static async fail(res: IncomingMessage): Promise<never> {
    let body = '';
    for await (const c of res) body += c;
    let p: { code?: string; message?: string } = {};
    try {
      p = JSON.parse(body) as typeof p;
    } catch {
      /* not JSON */
    }
    if (res.statusCode === 401) throw problem(502, 'HOST_AGENT_AUTH', 'The host agent rejected the API token');
    throw problem(res.statusCode ?? 502, p.code ?? 'HOST_AGENT_ERROR', p.message ?? 'The host agent failed');
  }

  json<T>(method: string, path: string, body: unknown, timeoutMs: number): Promise<T> {
    return new Promise((resolve, reject) => {
      const payload = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
      let req;
      try {
        req = this.open(method, path, timeoutMs, payload ? { 'content-type': 'application/json', 'content-length': payload.length } : {});
      } catch (e) {
        return reject(e);
      }
      req.on('response', (res) => {
        if ((res.statusCode ?? 500) >= 300) return void HostAgentClient.fail(res).catch(reject);
        let text = '';
        res.setEncoding('utf8');
        res.on('data', (c) => (text += c));
        res.on('end', () => {
          try {
            resolve(JSON.parse(text) as T);
          } catch {
            reject(problem(502, 'HOST_AGENT_ERROR', 'Unreadable answer from the host agent'));
          }
        });
      });
      req.on('timeout', () => req.destroy());
      req.on('error', () => reject(problem(503, 'HOST_AGENT_UNAVAILABLE', 'The server agent is not responding')));
      if (payload) req.write(payload);
      req.end();
    });
  }

  /** Stream the browser's upload body straight to the agent (no buffering in the API). */
  upload<T>(path: string, from: Request, timeoutMs = 30 * 60_000): Promise<T> {
    const rawLen = from.headers['content-length'];
    return this.streamPut<T>(path, from, typeof rawLen === 'string' ? rawLen : undefined, timeoutMs);
  }

  /** Stream an arbitrary Node Readable body straight to the host agent over Unix socket. */
  streamPut<T>(
    path: string,
    from: NodeJS.ReadableStream,
    contentLength?: string,
    timeoutMs = 30 * 60_000,
  ): Promise<T> {
    return new Promise((resolve, reject) => {
      const req = this.open('PUT', path, timeoutMs, {
        'content-type': 'application/octet-stream',
        ...(contentLength ? { 'content-length': contentLength } : {}),
      });
      req.on('response', (res) => {
        res.once('error', reject);
        res.once('aborted', () => reject(new Error('Agent upload response aborted')));
        if ((res.statusCode ?? 500) >= 300) return void HostAgentClient.fail(res).catch(reject);
        let text = '';
        res.on('data', (c) => (text += c));
        res.on('end', () => {
          try { resolve(JSON.parse(text) as T); } catch (err) { reject(err); }
        });
      });
      req.on('error', () => reject(problem(503, 'HOST_AGENT_UNAVAILABLE', 'The server agent is not responding')));
      req.once('timeout', () => req.destroy(new Error('Agent upload timed out')));
      from.once('error', (err) => req.destroy(err));
      from.pipe(req);
    });
  }

  /** Open a streaming GET to the host agent and return the validated IncomingMessage stream. */
  streamGet(path: string, timeoutMs = 10 * 60_000, range?: string): Promise<IncomingMessage> {
    return new Promise((resolve, reject) => {
      let req: ReturnType<HostAgentClient['open']>;
      try {
        req = this.open('GET', path, timeoutMs, range ? { range } : {});
      } catch (e) {
        return reject(e);
      }
      req.on('response', (res) => {
        if ((res.statusCode ?? 500) >= 300 && !(range && res.statusCode === 416)) return void HostAgentClient.fail(res).catch(reject);
        resolve(res);
      });
      req.on('error', () => reject(problem(503, 'HOST_AGENT_UNAVAILABLE', 'The server agent is not responding')));
      req.end();
    });
  }

  /** Stream a file from the agent to the browser, keeping its type and disposition. */
  async download(path: string, to: Response, range?: string): Promise<void> {
    const res = await this.streamGet(path, undefined, range);
    if (res.statusCode === 206 || res.statusCode === 416) to.statusCode = res.statusCode;
    for (const h of ['accept-ranges', 'content-range', 'content-type', 'content-length', 'content-disposition', 'x-content-type-options', 'content-security-policy']) {
      if (res.headers[h]) to.setHeader(h, res.headers[h] as string);
    }
    to.setHeader('cache-control', 'private, no-store');
    await new Promise<void>((resolve, reject) => {
      res.on('error', reject);
      res.on('end', () => resolve());
      to.once('close', () => {
        res.destroy();
        resolve();
      });
      res.pipe(to);
    });
  }
}
