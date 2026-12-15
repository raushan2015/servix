// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { networkInterfaces } from 'node:os';
import { Client, hostCompany, newCompany, newMember, sql } from './client.js';
import { RateLimitGuard } from '../src/core/http/rate-limit.guard.js';
import { redisNearlyFull } from '../src/modules/systems/shared/probes.js';

describe('core behaviour', () => {
  it('answers unauthenticated calls with problem+json 401', async () => {
    const res = await new Client().get('/chats');
    expect(res.status).toBe(401);
    expect(res.headers.get('content-type')).toContain('application/problem+json');
    expect(res.body).toMatchObject({ status: 401, code: 'UNAUTHENTICATED' });
    expect(res.body.requestId).toBe(res.headers.get('x-request-id'));
  });

  it('reports health of dependencies', async () => {
    const res = await new Client().get('/health/ready');
    expect(res.body.checks.database.status).toBe('up');
    expect(res.body.checks.redis.status).toBe('up');
  });

  it('gives a new company an owner role, and the server to the workspace that owns it', async () => {
    const { client } = await newCompany();
    const me = (await client.get('/me')).body;
    expect(me.role).toBe('owner');
    expect(me.permissions).not.toContain('server:manage');
    const { client: host } = await hostCompany();
    expect((await host.get('/me')).body.permissions).toEqual(expect.arrayContaining(['server:read', 'server:manage']));
  });

  it('returns field errors for invalid input', async () => {
    const { client } = await hostCompany();
    const chat = (await client.post('/chats', {})).body;
    const res = await client.post(`/chats/${chat.id}/messages`, { content: '' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
    expect(Object.keys(res.body.errors.fieldErrors)).toEqual(['content']);
  });

  it('replays POSTs with the same Idempotency-Key', async () => {
    const { client } = await hostCompany();
    const h = { 'idempotency-key': 'same-key-1' };
    const first = await client.post('/chats', {}, h);
    const second = await client.post('/chats', {}, h);
    expect(second.body.id).toBe(first.body.id);
    expect(second.headers.get('idempotent-replayed')).toBe('true');
    expect((await client.get('/chats')).body).toHaveLength(1);
  });

  it('enforces RBAC: a viewer can read but not write', async () => {
    const { client: owner, orgId } = await newCompany();
    const { client: viewer } = await newMember(orgId, 'viewer', 'Vera Viewer');

    expect((await owner.post('/settings/cache/clear')).status).toBeLessThan(300);
    expect((await viewer.get('/systems/overview')).status).toBe(200);
    const res = await viewer.post('/settings/cache/clear');
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('takes a change only from the panel’s own pages', async () => {
    const { client } = await newCompany();
    // The session cookie travels with requests from any page of the same host: one from elsewhere is refused.
    const foreign = await client.req('PATCH', '/api/v1/me', { location: 'elsewhere' }, { origin: 'https://evil.example' });
    expect([foreign.status, foreign.body.code]).toEqual([403, 'FORBIDDEN_ORIGIN']);
    const otherPort = await client.req('PATCH', '/api/v1/me', { location: 'elsewhere' }, { origin: 'http://localhost:8080' });
    expect(otherPort.status).toBe(403);
    // Reading is not a change, and the panel's own page is taken.
    expect((await client.req('GET', '/api/v1/me', undefined, { origin: 'https://evil.example' })).status).toBe(200);
    expect((await client.patch('/me', { location: 'Kathmandu' })).status).toBe(200);
  });

  it('takes a change from any address the server has on the panel’s port, not from another port of it', async () => {
    const ip = Object.values(networkInterfaces()).flat().find((a) => a && !a.internal && a.family === 'IPv4')?.address;
    if (!ip) return;
    const { client } = await newCompany();
    expect((await client.req('PATCH', '/api/v1/me', { location: 'Pokhara' }, { origin: `http://${ip}:3210` })).status).toBe(200);
    expect((await client.req('PATCH', '/api/v1/me', { location: 'elsewhere' }, { origin: `http://${ip}:8080` })).status).toBe(403);
  });

  it('does not keep an answer that carries a secret for a retry', async () => {
    const { client, password } = await newCompany();
    await client.post('/me/step-up', { password });
    const first = await client.post('/me/api-keys', { name: 'once' }, { 'idempotency-key': 'secret-once-1' });
    expect(first.body.secret).toMatch(/^tsk_/);
    const again = await client.post('/me/api-keys', { name: 'once' }, { 'idempotency-key': 'secret-once-1' });
    expect([again.status, again.body.code]).toEqual([409, 'IDEMPOTENCY_SECRET_GIVEN']);
    expect((await client.get('/me/api-keys')).body).toHaveLength(1);
  });
});

describe('limits while Redis cannot count', () => {
  const context = () => {
    const headers: Record<string, unknown> = {};
    return { headers, ctx: { switchToHttp: () => ({ getResponse: () => ({ setHeader: (k: string, v: unknown) => (headers[k] = v) }) }) } as never };
  };
  const guard = (exec: () => Promise<unknown>) => new RateLimitGuard({ multi: () => ({ incr: () => ({ expire: () => ({ exec }) }) }) } as never, { API_RATE_LIMIT_PER_MIN: 3 } as never);

  it.each([
    ['Redis is away', () => Promise.reject(new Error('ECONNREFUSED'))],
    // A Redis at its memory limit answers the command with an error instead of a number.
    ['Redis is full', () => Promise.resolve([[new Error('OOM command not allowed'), null], [null, 0]])],
  ])('%s: requests are still counted, in the API itself', async (_name, exec) => {
    const g = guard(exec);
    for (let i = 0; i < 3; i++) expect(await g.canActivate(context().ctx)).toBe(true);
    const last = context();
    await expect(g.canActivate(last.ctx)).rejects.toMatchObject({ status: 429 });
    expect(last.headers['RateLimit-Remaining']).toBe(0);
  });

  it('Redis close to its memory limit is a warning; one without a limit never is', () => {
    expect(redisNearlyFull(240 * 1_048_576, 256 * 1_048_576)).toBe(true);
    expect(redisNearlyFull(100 * 1_048_576, 256 * 1_048_576)).toBe(false);
    expect(redisNearlyFull(10 ** 12, 0)).toBe(false);
  });
});
