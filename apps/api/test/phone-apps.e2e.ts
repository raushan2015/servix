// Author: RAUSHAN KUMAR CHAUDHARY
import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { API, hostCompany, newCompany, totp } from './client.js';

const APP_ORIGIN = 'servix://app';

const address = () => [10, ...randomBytes(3)].join('.');

/**
 * A request as a phone app sends it: none of a browser's headers, no cookie jar. Each from an address of its own:
 * Better Auth limits sign-in and two-factor tries per address, and other tests sign in from this machine too.
 */
async function app(method: string, path: string, { body, token, headers = {} }: { body?: unknown; token?: string; headers?: Record<string, string> } = {}) {
  const res = await fetch(`${API()}${path}`, {
    method,
    headers: { 'x-forwarded-for': address(), ...(body !== undefined && { 'content-type': 'application/json' }), ...(token && { authorization: `Bearer ${token}` }), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, headers: res.headers, body: text && res.headers.get('content-type')?.includes('json') ? JSON.parse(text) : text };
}

const signIn = (email: string, password: string, headers: Record<string, string> = {}) => app('POST', '/api/auth/sign-in/email', { body: { email, password }, headers });

/** HTTP status a WebSocket is answered with (101 = opened; 502 = let through, but no host agent in the tests). */
function socket(path: string, headers: Record<string, string> = {}): Promise<number> {
  return new Promise((resolve) => {
    const ws = new WebSocket(`${API().replace('http', 'ws')}${path}`, { headers });
    ws.on('unexpected-response', (_req, res) => resolve(res.statusCode ?? 0));
    ws.on('open', () => (ws.close(), resolve(101)));
    ws.on('error', () => resolve(-1));
  });
}

describe('phone apps', () => {
  it('learn what an address is before signing in', async () => {
    const res = await app('GET', '/api/v1/panel');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ product: 'servix', version: expect.any(String), firstRun: expect.any(Boolean), sso: { google: false, microsoft: false, github: false } });
  });

  it('sign in with the session token in a header — a browser never gets it', async () => {
    const { email, password } = await newCompany();
    const res = await signIn(email, password);
    expect(res.status).toBe(200);
    const token = res.headers.get('set-auth-token')!;
    expect(token).toMatch(/\./);
    expect((await app('GET', '/api/v1/me', { token })).status).toBe(200);
    // The bare token a session's JSON shows is no key: only the signed one is.
    expect(res.body.token).toBeTruthy();
    expect((await app('GET', '/api/v1/me', { token: res.body.token })).status).toBe(401);

    // A page says where it comes from (Origin, Sec-Fetch-Site): its session stays in the cookie it cannot read.
    for (const headers of [{ origin: 'http://localhost:3210' }, { 'sec-fetch-site': 'same-origin' }]) {
      const page = await signIn(email, password, headers);
      expect(page.status).toBe(200);
      expect(page.headers.get('set-auth-token')).toBeNull();
      expect(page.headers.getSetCookie().join()).toContain('session_token');
    }

    // Changes from the app: with no Origin or its own. A page elsewhere is still refused.
    expect((await app('POST', '/api/v1/me/step-up', { token, body: { password } })).status).toBe(200);
    expect((await app('POST', '/api/v1/me/step-up', { token, body: { password }, headers: { origin: APP_ORIGIN } })).status).toBe(200);
    const elsewhere = await app('POST', '/api/v1/me/step-up', { token, body: { password }, headers: { origin: 'http://elsewhere.example.test' } });
    expect(elsewhere.body.code).toBe('FORBIDDEN_ORIGIN');

    // Signing out in the app ends that session.
    expect((await app('POST', '/api/auth/sign-out', { token, body: {} })).status).toBe(200);
    expect((await app('GET', '/api/v1/me', { token })).status).toBe(401);
  });

  it('send the two-factor code with the cookie of that step and their own Origin', async () => {
    const { client, email, password } = await newCompany();
    const from = { 'x-forwarded-for': address() };
    const { totpURI } = (await client.req('POST', '/api/auth/two-factor/enable', { password }, from)).body;
    expect((await client.req('POST', '/api/auth/two-factor/verify-totp', { code: totp(totpURI) }, from)).status).toBe(200);

    const first = await signIn(email, password);
    expect(first.body.twoFactorRedirect).toBe(true);
    expect(first.headers.get('set-auth-token')).toBeNull();
    const cookie = first.headers
      .getSetCookie()
      .map((c) => c.split(';')[0])
      .join('; ');
    // With a cookie Better Auth wants an Origin it trusts (a page elsewhere sends its own or none): the app sends
    // APP_ORIGIN. Better Auth does not check Origins while NODE_ENV is test, so that refusal cannot be seen here.
    const done = await app('POST', '/api/auth/two-factor/verify-totp', { body: { code: totp(totpURI) }, headers: { cookie, origin: APP_ORIGIN } });
    expect(done.status).toBe(200);
    const token = done.headers.get('set-auth-token')!;
    expect(token).toBeTruthy();
    expect((await app('GET', '/api/v1/me', { token })).status).toBe(200);
  });

  it('open a terminal with a ticket that works once', async () => {
    const { client, email, password } = await hostCompany();
    const terminal = (ticket: string) => socket(`/api/v1/ai-agents/terminal?mode=shell&ticket=${ticket}`);

    const t = await client.post('/me/socket-ticket');
    expect(t.status).toBe(200);
    expect(t.body).toEqual({ ticket: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/), expiresAt: expect.any(String) });
    expect(await terminal(t.body.ticket)).toBe(502);
    expect(await terminal(t.body.ticket)).toBe(401);
    expect(await terminal('x'.repeat(43))).toBe(401);
    // Without a ticket, as before: the cookie, from the panel's own address only.
    expect(await socket('/api/v1/ai-agents/terminal?mode=shell', { cookie: client.cookie })).toBe(403);
    expect(await socket('/api/v1/ai-agents/terminal?mode=shell', { cookie: client.cookie, origin: 'http://localhost:3210' })).toBe(502);

    // The app's own session; signing out takes back a ticket it had not used.
    const token = (await signIn(email, password)).headers.get('set-auth-token')!;
    const mine = (await app('POST', '/api/v1/me/socket-ticket', { token })).body.ticket as string;
    const left = (await app('POST', '/api/v1/me/socket-ticket', { token })).body.ticket as string;
    expect(await terminal(mine)).toBe(502);
    await app('POST', '/api/auth/sign-out', { token, body: {} });
    expect(await terminal(left)).toBe(401);

    // A browser-session ticket still needs that session's password confirmed for a container shell.
    const shell = async () => socket(`/api/v1/server/docker/containers/shell?id=abc123&ticket=${(await client.post('/me/socket-ticket')).body.ticket}`);
    expect(await shell()).toBe(403);
    await client.post('/me/step-up', { password });
    expect(await shell()).toBe(502);

    // A mobile Bearer-session ticket waives secondary password step-up.
    const mobileToken = (await signIn(email, password)).headers.get('set-auth-token')!;
    const mobileTicket = (await app('POST', '/api/v1/me/socket-ticket', { token: mobileToken })).body.ticket as string;
    expect(await socket(`/api/v1/server/docker/containers/shell?id=abc123&ticket=${mobileTicket}`)).toBe(502);
  });

  it('get no ticket with an API key, and a ticket opens nothing the account may not', async () => {
    const { client, password } = await hostCompany();
    await client.post('/me/step-up', { password });
    const key = (await client.post('/me/api-keys', { name: 'app', scope: 'full' })).body.secret as string;
    expect(key).toMatch(/^tsk_/);
    const refused = await app('POST', '/api/v1/me/socket-ticket', { token: key });
    expect(refused.status).toBe(403);
    expect(refused.body.code).toBe('TICKET_NEEDS_SESSION');

    const tenant = await newCompany();
    const ticket = (await tenant.client.post('/me/socket-ticket')).body.ticket as string;
    expect(await socket(`/api/v1/ai-agents/terminal?mode=shell&ticket=${ticket}`)).toBe(403);
  });
});
