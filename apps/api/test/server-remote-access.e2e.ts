// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { hostCompany, sql } from './client.js';

// No host agent in CI: these check the gates in front of My Server › Settings › Remote Access.
const KEY = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIPf6BSY4fIJo0+GztsPdy3T/9CHmK0u5Zhrvpo7SKFzy test@servix';

describe('my server — remote access gates', () => {
  it('reads reach the agent for a viewer; changes are for administrators', async () => {
    const { client: c, orgId } = await hostCompany();
    expect((await c.get('/server/remote-access')).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
    await sql(`UPDATE member SET role = 'viewer', areas = '{docker,vms,files,storage,smb,settings}' WHERE "organizationId" = $1`, [orgId]);
    expect((await c.get('/server/remote-access')).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
    expect((await c.get('/server/remote-access/fail2ban/report')).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
    expect((await c.post('/server/remote-access/keys', { user: 'root', key: KEY })).status).toBe(403);
    expect((await c.post('/server/remote-access/fail2ban/unban', { ip: '203.0.113.7' })).status).toBe(403);
  });

  it('anything that changes who can log in needs step-up', async () => {
    const { client: c } = await hostCompany();
    expect((await c.post('/server/remote-access/test', {})).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
    expect((await c.post('/server/remote-access/fail2ban/unban', { ip: '203.0.113.7' })).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
    for (const [p, b] of [
      ['/server/remote-access/service', { action: 'stop' }],
      ['/server/remote-access/install', {}],
      ['/server/remote-access/settings', { port: 2222 }],
      ['/server/remote-access/reset', {}],
      ['/server/remote-access/keys', { user: 'root', key: KEY }],
      ['/server/remote-access/keys/remove', { user: 'root', fingerprint: 'SHA256:t/CuFWbUfbYTLhG4ISK2aPI1vWxcwl2ApMiw6JXPSJg' }],
      ['/server/remote-access/sessions/terminate', { pid: 1234 }],
      ['/server/remote-access/users/access', { user: 'bob', allow: false }],
      ['/server/remote-access/sftp', { enabled: true }],
      ['/server/remote-access/sftp/user', { user: 'bob', on: true }],
      ['/server/remote-access/ip-rules', { list: 'blocked', address: '203.0.113.0/24' }],
      ['/server/remote-access/ip-rules/remove', { list: 'blocked', address: '203.0.113.0/24' }],
      ['/server/remote-access/fail2ban', { enabled: true }],
      ['/server/remote-access/fail2ban/install', {}],
    ] as const) {
      expect((await c.post(p, b)).body.code, p).toBe('STEP_UP_REQUIRED');
    }
  });

  it('validates input before anything reaches the host', async () => {
    const { client: c, password } = await hostCompany();
    await c.post('/me/step-up', { password });
    expect((await c.post('/server/remote-access/settings', { port: 70000 })).status).toBe(400);
    expect((await c.post('/server/remote-access/settings', { permitRootLogin: 'maybe' })).status).toBe(400);
    expect((await c.post('/server/remote-access/keys', { user: 'root; reboot', key: KEY })).status).toBe(400);
    expect((await c.post('/server/remote-access/keys', { user: 'root', key: `${KEY}\nssh-rsa AAAA` })).status).toBe(400);
    expect((await c.post('/server/remote-access/keys/remove', { user: 'root', fingerprint: 'MD5:aa' })).status).toBe(400);
    expect((await c.post('/server/remote-access/sftp', { chrootDirectory: '/srv/../etc' })).status).toBe(400);
    expect((await c.post('/server/remote-access/ip-rules', { list: 'blocked', address: '*' })).status).toBe(400);
    expect((await c.post('/server/remote-access/fail2ban', { maxRetry: 0 })).status).toBe(400);
    expect((await c.post('/server/remote-access/service', { action: 'kill' })).status).toBe(400);
  });
});
