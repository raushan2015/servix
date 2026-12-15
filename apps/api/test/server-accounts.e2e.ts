// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { hostCompany, sql } from './client.js';

// No host agent in CI: these check the gates in front of My Server › Settings › Users & Groups.
describe('my server — users & groups gates', () => {
  it('a viewer can read, only administrators change', async () => {
    const { client: c, orgId } = await hostCompany();
    expect((await c.get('/server/accounts')).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
    await sql(`UPDATE member SET role = 'viewer', areas = '{docker,vms,files,storage,smb,settings}' WHERE "organizationId" = $1`, [orgId]);
    expect((await c.get('/server/accounts')).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
    expect((await c.post('/server/accounts/users', { name: 'alice' })).status).toBe(403);
  });

  it('every account change needs step-up', async () => {
    const { client: c } = await hostCompany();
    for (const [p, b] of [
      ['/server/accounts/users', { name: 'alice', password: 'Secret-pass-1' }],
      ['/server/accounts/users/update', { name: 'alice', shell: '/bin/bash' }],
      ['/server/accounts/users/password', { name: 'alice', password: 'Secret-pass-1' }],
      ['/server/accounts/users/lock', { name: 'alice', locked: true }],
      ['/server/accounts/users/delete', { name: 'alice' }],
      ['/server/accounts/groups', { name: 'devs' }],
      ['/server/accounts/groups/delete', { name: 'devs' }],
      ['/server/accounts/groups/members', { group: 'devs', user: 'alice' }],
      ['/server/accounts/groups/members/remove', { group: 'devs', user: 'alice' }],
      ['/server/accounts/sudo', { timeoutMinutes: 5 }],
      ['/server/accounts/sudo/install', {}],
      ['/server/accounts/policy', { minLength: 12 }],
    ] as const) {
      expect((await c.post(p, b)).body.code, p).toBe('STEP_UP_REQUIRED');
    }
  });

  it('validates input before anything reaches the host', async () => {
    const { client: c, password } = await hostCompany();
    await c.post('/me/step-up', { password });
    expect((await c.post('/server/accounts/users', { name: 'Root; reboot' })).status).toBe(400);
    expect((await c.post('/server/accounts/users', { name: 'alice', password: 'short' })).status).toBe(400);
    expect((await c.post('/server/accounts/users', { name: 'alice', fullName: 'a:b' })).status).toBe(400);
    expect((await c.post('/server/accounts/users/password', { name: 'alice', password: 'two\nlines-pass' })).status).toBe(400);
    expect((await c.post('/server/accounts/groups', { name: 'devs', gid: 70000 })).status).toBe(400);
    expect((await c.post('/server/accounts/sudo', { logFile: '/etc/shadow' })).status).toBe(400);
    expect((await c.post('/server/accounts/policy', { minLength: 3 })).status).toBe(400);
  });
});
