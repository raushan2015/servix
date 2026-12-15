// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { API, Client, hostCompany, newCompany, sql } from './client.js';

const put = (c: Client, path: string, body: unknown) => c.req('PUT', `/api/v1${path}`, body);
/** HTTP status the terminal WebSocket is answered with from `origin` (403 = that address is not accepted). */
function terminalFrom(origin: string, cookie: string): Promise<number> {
  return new Promise((resolve) => {
    const ws = new WebSocket(`${API().replace('http', 'ws')}/api/v1/ai-agents/terminal?mode=login&tool=claude-code`, { headers: { origin, cookie } });
    ws.on('unexpected-response', (_req, res) => resolve(res.statusCode ?? 0));
    ws.on('open', () => (ws.close(), resolve(101)));
    ws.on('error', () => resolve(-1));
  });
}

// Settings of the whole install, entered in the panel instead of a file on the server.
describe('settings of the install — mail server, panel address', () => {
  it('only the organization that owns the server reaches them, and a change asks for the password', async () => {
    const tenant = await newCompany();
    for (const p of ['email', 'address']) expect((await tenant.client.get(`/settings/server/${p}`)).status, p).toBe(403);

    const { client: c } = await hostCompany();
    expect((await c.get('/settings/server/email')).body).toMatchObject({ source: 'none', host: '', passwordHint: null });
    const refused = await put(c, '/settings/server/email', { host: 'smtp.example.test', port: 587, security: 'starttls', username: 'u', password: 'p', fromName: '', fromAddress: '' });
    expect(refused.body.code).toBe('STEP_UP_REQUIRED');
    expect((await c.post('/settings/server/email/test')).body.code).toBe('EMAIL_NOT_SET');
  });

  it('keeps the mail password sealed and never gives it back', async () => {
    const { client: c, password } = await hostCompany();
    await c.post('/me/step-up', { password });
    expect((await c.get('/me/notifications')).body.emailConfigured).toBe(false);
    const saved = await put(c, '/settings/server/email', { host: 'smtp.example.test', port: 465, security: 'tls', username: 'mailer@example.test', password: 'mail-secret-1234', fromName: 'Servix', fromAddress: 'panel@example.test' });
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({ source: 'panel', host: 'smtp.example.test', port: 465, security: 'tls', fromAddress: 'panel@example.test' });
    expect(saved.body.passwordHint).toMatch(/^•+1234$/);
    expect(JSON.stringify(saved.body)).not.toContain('mail-secret');
    const [row] = await sql<{ value: { password: string } }>(`SELECT value FROM server_setting WHERE key = 'email'`);
    expect(row!.value.password).toMatch(/^v1\./);
    expect((await c.get('/me/notifications')).body.emailConfigured).toBe(true);

    // No password typed: the stored one stays. An empty host turns sending off.
    const again = await put(c, '/settings/server/email', { host: 'smtp.example.test', port: 587, security: 'starttls', username: 'mailer@example.test', fromName: '', fromAddress: '' });
    expect(again.body.passwordHint).toMatch(/1234$/);
    expect((await put(c, '/settings/server/email', { host: '', port: 587, security: 'starttls', username: '', fromName: '', fromAddress: '' })).body.source).toBe('none');
    expect((await put(c, '/settings/server/email', { host: 'not a host', port: 587, security: 'starttls', username: '', fromName: '', fromAddress: '' })).status).toBe(400);
  });

  it("the address entered in the panel is accepted at once, and the server's own always is", async () => {
    const { client: c, password } = await hostCompany();
    await c.post('/me/step-up', { password });
    expect((await c.get('/settings/server/address')).body).toMatchObject({ url: 'http://localhost:3210', setHere: false });
    // 502: accepted, then no host agent in the tests. 403: the address is refused.
    expect(await terminalFrom('http://panel.example.test:3210', c.cookie)).toBe(403);

    const saved = await put(c, '/settings/server/address', { url: 'http://panel.example.test:3210', extraOrigins: ['http://tunnel.example.test'] });
    expect(saved.body).toMatchObject({ url: 'http://panel.example.test:3210', extraOrigins: ['http://tunnel.example.test'], setHere: true });
    expect(await terminalFrom('http://panel.example.test:3210', c.cookie)).toBe(502);
    expect(await terminalFrom('http://tunnel.example.test', c.cookie)).toBe(502);
    expect(await terminalFrom('http://localhost:3210', c.cookie)).toBe(502);
    expect(await terminalFrom('http://elsewhere.example.test', c.cookie)).toBe(403);
    expect((await put(c, '/settings/server/address', { url: 'panel.example.test', extraOrigins: [] })).status).toBe(400);
    // The session that made the change is still good.
    expect((await c.get('/me')).status).toBe(200);

    // Back, for the other tests of this run.
    await put(c, '/settings/server/address', { url: 'http://localhost:3210', extraOrigins: [] });
  });
});
