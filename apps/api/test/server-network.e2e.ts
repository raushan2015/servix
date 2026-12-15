// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { hostCompany, sql } from './client.js';

// No host agent in CI: these check the gates in front of My Server › Settings › Network.
const CFG = { name: 'eth0', ipv4: { method: 'static', addresses: ['192.168.1.10/24'], gateway: '192.168.1.1' }, ipv6: { method: 'auto', addresses: [] }, dns: ['1.1.1.1'], mtu: null, routes: [] };

describe('my server — network settings gates', () => {
  it('reads reach the agent for a viewer; changes are for administrators', async () => {
    const { client: c, orgId } = await hostCompany();
    for (const p of ['/server/network', '/server/network/config?name=eth0', '/server/network/traffic?name=eth0', '/server/network/report']) {
      expect((await c.get(p)).body.code, p).toBe('HOST_AGENT_NOT_CONFIGURED');
    }
    await sql(`UPDATE member SET role = 'viewer', areas = '{docker,vms,files,storage,smb,settings}' WHERE "organizationId" = $1`, [orgId]);
    expect((await c.get('/server/network')).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
    expect((await c.post('/server/network/restart', { name: 'eth0' })).status).toBe(403);
    expect((await c.post('/server/network/diagnose', { tool: 'ping', target: '1.1.1.1' })).status).toBe(403);
  });

  it('address, link, route and DNS changes need step-up; restart, confirm and diagnostics do not', async () => {
    const { client: c } = await hostCompany();
    for (const [p, b] of [
      ['/server/network/restart', { name: 'eth0' }],
      ['/server/network/confirm', { id: '0123abcd' }],
      ['/server/network/revert', { id: '0123abcd' }],
      ['/server/network/diagnose', { tool: 'port', target: 'example.com', port: 443 }],
    ] as const) {
      expect((await c.post(p, b)).body.code, p).toBe('HOST_AGENT_NOT_CONFIGURED');
    }
    for (const [p, b] of [
      ['/server/network/config', CFG],
      ['/server/network/link', { name: 'eth0', up: false }],
      ['/server/network/vlan', { ...CFG, name: undefined, parent: 'eth0', vlanId: 10 }],
      ['/server/network/remove', { name: 'eth0.10' }],
      ['/server/network/route', { dev: 'eth0', destination: '10.0.0.0/8', gateway: '192.168.1.254', metric: null, persist: false }],
      ['/server/network/route/delete', { dev: 'eth0', destination: '10.0.0.0/8', gateway: '192.168.1.254', metric: null, protocol: 'static' }],
      ['/server/network/dns', { servers: ['1.1.1.1'], searchDomains: [], options: [] }],
    ] as const) {
      expect((await c.post(p, b)).body.code, p).toBe('STEP_UP_REQUIRED');
    }
  });

  it('validates input before anything reaches the host', async () => {
    const { client: c, password } = await hostCompany();
    await c.post('/me/step-up', { password });
    expect((await c.get('/server/network/config?name=eth0;reboot')).status).toBe(400);
    expect((await c.post('/server/network/config', { ...CFG, name: '-eth0' })).status).toBe(400);
    expect((await c.post('/server/network/config', { ...CFG, ipv4: { method: 'static', addresses: [], gateway: null } })).status).toBe(400);
    expect((await c.post('/server/network/config', { ...CFG, ipv4: { method: 'static', addresses: ['300.1.1.1/24'], gateway: null } })).status).toBe(400);
    expect((await c.post('/server/network/config', { ...CFG, mtu: 20 })).status).toBe(400);
    expect((await c.post('/server/network/dns', { servers: ['1.1.1.1; rm -rf /'], searchDomains: [], options: [] })).status).toBe(400);
    expect((await c.post('/server/network/route', { dev: 'eth0', destination: '$(reboot)', gateway: null, metric: null, persist: false })).status).toBe(400);
    expect((await c.post('/server/network/vlan', { ...CFG, parent: 'eth0', vlanId: 5000 })).status).toBe(400);
    expect((await c.post('/server/network/diagnose', { tool: 'ping', target: '-f 1.1.1.1' })).status).toBe(400);
    expect((await c.post('/server/network/diagnose', { tool: 'port', target: 'example.com', port: 70000 })).status).toBe(400);
    expect((await c.post('/server/network/confirm', { id: '../x' })).status).toBe(400);
  });
});
