// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { hostCompany, sql } from './client.js';

// No host agent in CI: these check the gates in front of My Server › Settings › Services.
describe('my server — services gates', () => {
  it('a viewer can read, only administrators change', async () => {
    const { client: c, orgId } = await hostCompany();
    for (const p of ['/server/services', '/server/services/detail?name=ssh', '/server/services/logs?name=ssh&lines=50', '/server/services/override?name=ssh']) expect((await c.get(p)).body.code, p).toBe('HOST_AGENT_NOT_CONFIGURED');
    await sql(`UPDATE member SET role = 'viewer', areas = '{docker,vms,files,storage,smb,settings}' WHERE "organizationId" = $1`, [orgId]);
    expect((await c.get('/server/services')).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
    expect((await c.post('/server/services/action', { name: 'ssh', action: 'restart' })).status).toBe(403);
  });

  it('commands, overrides and custom services need step-up', async () => {
    const { client: c } = await hostCompany();
    for (const [p, b] of [
      ['/server/services/action', { name: 'nginx', action: 'restart' }],
      ['/server/services/startup', { name: 'nginx', mode: 'disabled' }],
      ['/server/services/daemon-reload', {}],
    ] as const) {
      expect((await c.post(p, b)).body.code, p).toBe('HOST_AGENT_NOT_CONFIGURED');
    }
    for (const [p, b] of [
      ['/server/services/command', { name: 'nginx', command: 'status' }],
      ['/server/services/override', { name: 'nginx', text: '[Service]\nNice=5\n' }],
      ['/server/services/create', { name: 'app', description: 'App', execStart: '/usr/bin/node /srv/app.js', restart: 'always', enable: true, start: true }],
      ['/server/services/delete', { name: 'app' }],
    ] as const) {
      expect((await c.post(p, b)).body.code, p).toBe('STEP_UP_REQUIRED');
    }
  });

  it('validates input before anything reaches the host', async () => {
    const { client: c, password } = await hostCompany();
    await c.post('/me/step-up', { password });
    expect((await c.post('/server/services/action', { name: 'ssh; reboot', action: 'start' })).status).toBe(400);
    expect((await c.post('/server/services/action', { name: 'ssh', action: 'kill -9' })).status).toBe(400);
    expect((await c.post('/server/services/startup', { name: 'ssh', mode: 'on' })).status).toBe(400);
    expect((await c.post('/server/services/create', { name: 'App', description: 'x', execStart: '/bin/true', restart: 'always', enable: true, start: true })).status).toBe(400);
    expect((await c.post('/server/services/create', { name: 'app', description: 'x', execStart: 'node app.js', restart: 'always', enable: true, start: true })).status).toBe(400);
    expect((await c.post('/server/services/create', { name: 'app', description: 'x\nExecStartPre=/bin/sh', execStart: '/bin/true', restart: 'always', enable: true, start: true })).status).toBe(400);
    expect((await c.get('/server/services/logs?name=ssh&lines=999999')).status).toBe(400);
  });
});
