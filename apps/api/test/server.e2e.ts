// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { hostCompany, newCompany, settle, sql } from './client.js';

// CI has no host agent: the API must degrade cleanly and keep the permission gate.
describe('my server', () => {
  it('reports that no host agent is configured', async () => {
    const { client: c } = await hostCompany();
    expect((await c.get('/server/servers')).body).toEqual([]);
    const res = await c.get('/server/overview');
    expect(res.status).toBe(503);
    expect(res.body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
    expect((await c.get('/server/history?window=2y')).status).toBe(400);
  });

  it('is invisible to tenants: only the host-owner organization reaches the server', async () => {
    const { client: tenant } = await newCompany();
    for (const path of ['/server/servers', '/server/overview', '/server/docker/summary', '/server/files/roots', '/server/vms/summary']) {
      expect((await tenant.get(path)).status, path).toBe(403);
    }
    const me = await tenant.get('/me');
    expect(me.body.role).toBe('owner');
    expect(me.body.permissions).not.toContain('server:read');
    expect(me.body.permissions).not.toContain('server:manage');

    const { client: host } = await hostCompany();
    expect((await host.get('/me')).body.permissions).toEqual(expect.arrayContaining(['server:read', 'server:manage']));
  });

  it('opens for a viewer the parts of the server they were given, and no others', async () => {
    const { client: c, orgId } = await hostCompany();
    await sql(`UPDATE member SET role = 'viewer', areas = '{docker}' WHERE "organizationId" = $1`, [orgId]);
    // The Dashboard is everyone's (503: no server agent in the tests — the request got through).
    expect((await c.get('/server/overview')).status).toBe(503);
    expect((await c.get('/server/docker/containers')).status).toBe(503);
    for (const path of ['/server/vms', '/server/files/roots', '/server/storage', '/server/smb/shares', '/server/system', '/server/logs/sources', '/server/packages']) {
      const res = await c.get(path);
      expect([path, res.status, res.body.code]).toEqual([path, 403, 'AREA_NOT_ALLOWED']);
    }
    // AI and the terminal are the administrators' alone, whatever was ticked.
    expect((await c.get('/chats')).status).toBe(403);
    expect((await c.get('/ai-agents')).status).toBe(403);
  });

  it('lets an operator start and stop what runs, and change nothing else', async () => {
    const { client: c, orgId } = await hostCompany();
    await sql(`UPDATE member SET role = 'operator', areas = '{docker,vms}' WHERE "organizationId" = $1`, [orgId]);
    expect((await c.post('/server/docker/containers/action', { id: 'abc123', action: 'restart' })).status).toBe(503);
    expect((await c.post('/server/vms/action', { name: 'vm1', action: 'start' })).status).toBe(503);
    expect((await c.post('/server/docker/images/pull', { image: 'nginx' })).body.code).toBe('FORBIDDEN');
    expect((await c.post('/server/docker/containers/remove', { id: 'abc123' })).body.code).toBe('FORBIDDEN');
    // A viewer of the same parts cannot.
    await sql(`UPDATE member SET role = 'viewer' WHERE "organizationId" = $1`, [orgId]);
    expect((await c.post('/server/docker/containers/action', { id: 'abc123', action: 'restart' })).body.code).toBe('FORBIDDEN');
  });

  it('writes down a change that was asked for and did not happen', async () => {
    const { client: c, orgId } = await hostCompany();
    // No server agent in the tests: the change fails — and that is in the audit log, with who asked.
    expect((await c.post('/server/time/sync')).status).toBe(503);
    await settle();
    const [row] = await sql(`SELECT "actorUserId", metadata FROM audit_log WHERE "organizationId" = $1 AND action = 'server.action_failed'`, [orgId]);
    expect(row.actorUserId).toBeTruthy();
    expect(row.metadata).toMatchObject({ action: 'time.sync', target: 'time' });
    expect(row.metadata.error).toContain('host agent');
  });
});
