// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { hostCompany, sql } from './client.js';

// No host agent in CI: these check the gates in front of My Server › Settings › Security.
describe('my server — security gates', () => {
  it('a viewer can read, only administrators change', async () => {
    const { client: c, orgId } = await hostCompany();
    for (const p of ['/server/security', '/server/security/audit-log?category=sudo']) expect((await c.get(p)).body.code, p).toBe('HOST_AGENT_NOT_CONFIGURED');
    await sql(`UPDATE member SET role = 'viewer', areas = '{docker,vms,files,storage,smb,settings}' WHERE "organizationId" = $1`, [orgId]);
    expect((await c.get('/server/security')).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
    expect((await c.post('/server/security/firewall/reload', {})).status).toBe(403);
  });

  it('firewall, jails, bans and MAC changes need step-up', async () => {
    const { client: c } = await hostCompany();
    for (const [p, b] of [
      ['/server/security/firewall/reload', {}],
      ['/server/security/fail2ban/unban', { ip: '203.0.113.5' }],
    ] as const) {
      expect((await c.post(p, b)).body.code, p).toBe('HOST_AGENT_NOT_CONFIGURED');
    }
    for (const [p, b] of [
      ['/server/security/firewall/enabled', { enabled: true, keepPorts: [22] }],
      ['/server/security/firewall/rules', { action: 'allow', direction: 'in', protocol: 'tcp', port: '443' }],
      ['/server/security/firewall/rules/delete', { id: 'allow 443/tcp' }],
      ['/server/security/firewall/reset', {}],
      ['/server/security/firewall/install', {}],
      ['/server/security/jails', { jail: 'sshd', enabled: true }],
      ['/server/security/fail2ban/defaults', { banTimeMin: 60 }],
      ['/server/security/fail2ban/ban', { ip: '203.0.113.5' }],
      ['/server/security/apparmor/profile', { name: '/usr/sbin/smbd', mode: 'enforce' }],
      ['/server/security/selinux', { mode: 'enforcing' }],
      ['/server/security/updates/install', {}],
    ] as const) {
      expect((await c.post(p, b)).body.code, p).toBe('STEP_UP_REQUIRED');
    }
  });

  it('validates input before anything reaches the host', async () => {
    const { client: c, password } = await hostCompany();
    await c.post('/me/step-up', { password });
    expect((await c.post('/server/security/firewall/rules', { action: 'allow', direction: 'in', protocol: 'tcp' })).status).toBe(400);
    expect((await c.post('/server/security/firewall/rules', { action: 'allow', direction: 'in', protocol: 'tcp', port: '22; reboot' })).status).toBe(400);
    expect((await c.post('/server/security/firewall/rules', { action: 'open', direction: 'in', protocol: 'tcp', port: '22' })).status).toBe(400);
    expect((await c.post('/server/security/firewall/rules', { action: 'deny', direction: 'in', protocol: 'any', source: 'evil.com' })).status).toBe(400);
    expect((await c.post('/server/security/jails', { jail: 'sshd; rm', enabled: true })).status).toBe(400);
    expect((await c.post('/server/security/fail2ban/ban', { ip: 'x' })).status).toBe(400);
    expect((await c.get('/server/security/audit-log?category=secrets')).status).toBe(400);
  });
});
