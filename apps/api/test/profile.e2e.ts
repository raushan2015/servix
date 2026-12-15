// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { API, hostCompany, newCompany, settle } from './client.js';

describe('me (User Profile)', () => {
  it('updates profile, preferences and avatar', async () => {
    const { client: c } = await newCompany();
    const me = (await c.patch('/me', { phone: '+81 90-1234-5678', title: 'Founder', skills: ['AI'], website: '' })).body;
    expect(me.user).toMatchObject({ phone: '+81 90-1234-5678', title: 'Founder', skills: ['AI'], website: null });
    expect((await c.patch('/me', { github: 'nope' })).status).toBe(400);

    await c.patch('/me/preferences', { notifyEmail: false });
    const prefs = (await c.patch('/me/preferences', { theme: 'dark' })).body.user.preferences;
    expect(prefs).toEqual({ notifyEmail: false, theme: 'dark' });

    const png = 'data:image/png;base64,iVBORw0KGgo=';
    expect((await c.req('PUT', '/api/v1/me/avatar', { dataUrl: png })).body.user.image).toBe(png);
    expect((await c.del('/me/avatar')).body.user.image).toBeNull();
    expect((await c.req('PUT', '/api/v1/me/avatar', { dataUrl: 'data:text/html;base64,AA==' })).status).toBe(400);

    await settle();
    const feed = (await c.get('/activity?limit=5')).body.data.map((a: any) => a.message);
    expect(feed).toContain('Updated profile information');
  });

  it('exports data without secrets', async () => {
    const { client: c } = await newCompany();
    const res = await c.get('/me/export');
    expect(res.headers.get('content-disposition')).toContain('my-data.json');
    expect(res.body.profile.email).toMatch(/@example\.com$/);
    expect(JSON.stringify(res.body)).not.toMatch(/"(token|password|hash)"/);
  });
});

describe('api keys', () => {
  it('shows the secret once, authenticates with it, and revokes', async () => {
    const { client: c, password } = await newCompany();
    // A key acts as its owner from anywhere: making one asks for the password again.
    expect((await c.post('/me/api-keys', { name: 'CI deploy' })).body.code).toBe('STEP_UP_REQUIRED');
    await c.post('/me/step-up', { password });
    const created = (await c.post('/me/api-keys', { name: 'CI deploy' })).body;
    expect(created.secret).toMatch(/^tsk_/);
    // ...and a key cannot confirm the password for itself.
    const confirm = await fetch(`${API()}/api/v1/me/step-up`, { method: 'POST', headers: { authorization: `Bearer ${created.secret}`, 'content-type': 'application/json' }, body: JSON.stringify({ password }) });
    expect(confirm.status).toBe(403);
    const list = (await c.get('/me/api-keys')).body;
    expect(list).toHaveLength(1);
    expect(list[0].secret).toBeUndefined();

    const viaKey = await fetch(`${API()}/api/v1/me`, { headers: { authorization: `Bearer ${created.secret}` } });
    expect(viaKey.status).toBe(200);
    // Every key ends, and one that nothing was said about only looks.
    expect(created.scope).toBe('read');
    expect(Date.parse(created.expiresAt)).toBeLessThan(Date.now() + 91 * 86_400_000);
    expect((await c.post('/me/api-keys', { name: 'for ever', expiresInDays: null })).status).toBe(400);

    expect((await c.del(`/me/api-keys/${created.id}`)).status).toBe(204);
    const after = await fetch(`${API()}/api/v1/me`, { headers: { authorization: `Bearer ${created.secret}` } });
    expect(after.status).toBe(401);
  });

  it('a key that only looks changes nothing and reaches nothing of an administrator; one with full access does what its owner may', async () => {
    const { client: c, password } = await hostCompany();
    await c.post('/me/step-up', { password });
    const key = async (scope?: string) => (await c.post('/me/api-keys', { name: `key ${scope ?? 'default'}`, ...(scope && { scope }) })).body.secret as string;
    const call = (secret: string, method: string, path: string, body?: unknown) =>
      fetch(`${API()}/api/v1${path}`, { method, headers: { authorization: `Bearer ${secret}`, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });

    const read = await key();
    expect((await call(read, 'GET', '/me')).status).toBe(200);
    // Changing something: refused whatever it is.
    const put = await call(read, 'PUT', '/chats/policy', { policy: 'never_ask' });
    expect([put.status, (await put.json()).code]).toEqual([403, 'API_KEY_READ_ONLY']);
    expect((await call(read, 'PATCH', '/me', { name: 'Changed By Key' })).status).toBe(403);
    // Reading what only an administrator reads: refused too.
    const audit = await call(read, 'GET', '/settings/audit-logs');
    expect([audit.status, (await audit.json()).code]).toEqual([403, 'API_KEY_READ_ONLY']);

    const full = await key('full');
    expect((await call(full, 'GET', '/settings/audit-logs')).status).toBe(200);
    expect((await call(full, 'PATCH', '/me', { name: 'Changed By Key' })).status).toBe(200);
  });

  it('cannot revoke another user’s key', async () => {
    const { client: a, password } = await newCompany();
    const { client: b } = await newCompany();
    await a.post('/me/step-up', { password });
    const key = (await a.post('/me/api-keys', { name: 'mine' })).body;
    expect((await b.del(`/me/api-keys/${key.id}`)).status).toBe(404);
  });
});

describe('techshan.app linking', () => {
  it('returns status, generates /connect URL for server managers, and handles unverified callback safely', async () => {
    const { client: host } = await hostCompany();
    const status = (await host.get('/me/techshan-account')).body;
    expect(status).toMatchObject({
      connected: false,
      email: null,
      canManage: true,
    });
    expect(status.serverId).toMatch(/^TS(-[0-9A-F]{4}){5}$/);

    const connect = (await host.post('/me/techshan-account/connect', {
      panelUrl: 'https://panel.example.com',
      returnOrigin: 'https://panel.example.com',
    })).body;
    const u = new URL(connect.url);
    expect(u.pathname).toBe('/connect');
    expect(u.searchParams.get('server')).toBe(status.serverId);
    expect(u.searchParams.get('panelUrl')).toBe('https://panel.example.com');
    expect(u.searchParams.get('return')).toBe('https://panel.example.com/api/v1/me/techshan-account/callback');

    const { client: tenant } = await newCompany();
    const publicStatus = await tenant.get('/me/techshan-account');
    expect(publicStatus.status).toBe(200);
    expect(publicStatus.body).toMatchObject({
      canManage: false, techshanUrl: status.techshanUrl, connected: false,
      email: null, name: null, serverId: '', panelUrl: '', linkedAt: null, lastSyncedAt: null,
    });
    expect((await tenant.post('/me/techshan-account/connect', {})).status).toBe(403);
    expect((await host.post('/me/techshan-account/sync', {})).status).toBe(409);

    const badCb = await fetch(`${API()}/api/v1/me/techshan-account/callback?code=bad&state=unknown`, { redirect: 'manual' });
    expect(badCb.status).toBe(302);
    expect(badCb.headers.get('location')).toContain('/settings/about-license?techshan=error');
  });
});
