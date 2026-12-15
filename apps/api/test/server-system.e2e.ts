// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { hostCompany, sql } from './client.js';

// No host agent in CI: these check the gates in front of My Server › Settings › System.
describe('my server — system settings gates', () => {
  it('reads reach the agent; environment and /etc files are owner only', async () => {
    const { client: c, orgId } = await hostCompany();
    for (const p of ['/server/system', '/server/system/locale', '/server/system/report', '/server/time', '/server/time/zones', '/server/system/environment', '/server/config-files?path=/etc/hosts', '/server/config-files/list?path=/etc/default']) {
      expect((await c.get(p)).body.code, p).toBe('HOST_AGENT_NOT_CONFIGURED');
    }
    await sql(`UPDATE member SET role = 'viewer', areas = '{docker,vms,files,storage,smb,settings}' WHERE "organizationId" = $1`, [orgId]);
    expect((await c.get('/server/system')).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
    expect((await c.get('/server/system/environment')).status).toBe(403);
    expect((await c.get('/server/config-files?path=/etc/hosts')).status).toBe(403);
    expect((await c.post('/server/time/zone', { timeZone: 'Asia/Tokyo' })).status).toBe(403);
  });

  it('renaming, environment, system files, upgrade and power-off need step-up; routine changes do not', async () => {
    const { client: c } = await hostCompany();
    for (const [p, b] of [
      ['/server/system/prompt', { show: true }],
      ['/server/system/locale', { lang: 'en_US.UTF-8' }],
      ['/server/system/locale/keyboard', { layout: 'us' }],
      ['/server/time/zone', { timeZone: 'Asia/Tokyo' }],
      ['/server/time/ntp', { enabled: true }],
      ['/server/time/servers', { servers: [{ address: 'pool.ntp.org', enabled: true }] }],
      ['/server/time/sync', {}],
      ['/server/updates/check', {}],
    ] as const) {
      expect((await c.post(p, b)).body.code, p).toBe('HOST_AGENT_NOT_CONFIGURED');
    }
    for (const [p, b] of [
      ['/server/system/hostname', { hostname: 'nas' }],
      ['/server/system/domain', { domain: 'home.lan' }],
      ['/server/system/environment', { vars: [{ key: 'TZ', value: 'UTC' }] }],
      ['/server/system/shutdown', {}],
      ['/server/config-files', { path: '/etc/hosts', content: '127.0.0.1 localhost\n' }],
      ['/server/config-files/restore', { path: '/etc/hosts' }],
      ['/server/updates/upgrade', {}],
    ] as const) {
      expect((await c.post(p, b)).body.code, p).toBe('STEP_UP_REQUIRED');
    }
  });

  it('validates input before anything reaches the host', async () => {
    const { client: c, password } = await hostCompany();
    await c.post('/me/step-up', { password });
    expect((await c.post('/server/system/hostname', { hostname: 'bad_name!' })).status).toBe(400);
    expect((await c.post('/server/system/hostname', { hostname: '-lead' })).status).toBe(400);
    expect((await c.post('/server/system/domain', { domain: 'a..b; rm' })).status).toBe(400);
    expect((await c.post('/server/time/zone', { timeZone: '../../etc/passwd' })).status).toBe(400);
    expect((await c.post('/server/time/servers', { servers: [{ address: 'x; reboot', enabled: true }] })).status).toBe(400);
    expect((await c.post('/server/system/locale', { lang: 'en_US.UTF-8; reboot' })).status).toBe(400);
    expect((await c.post('/server/system/environment', { vars: [{ key: '1BAD', value: 'x' }] })).status).toBe(400);
    expect((await c.post('/server/system/environment', { vars: [{ key: 'A', value: 'two\nlines' }] })).status).toBe(400);
    expect((await c.post('/server/config-files', { path: '/root/.ssh/authorized_keys', content: 'x' })).status).toBe(400);
    expect((await c.post('/server/config-files', { path: '/etc/../root/x', content: 'x' })).status).toBe(400);
    expect((await c.get('/server/tasks/not-a-uuid')).status).toBe(400);
  });
});
