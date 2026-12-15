// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { hostCompany, newCompany, sql } from './client.js';

describe('UPS access and validation', () => {
  it('permits settings viewers to read but not control devices, and isolates other tenants', async () => {
    const { client: c, orgId } = await hostCompany();
    expect((await c.get('/server/ups')).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
    await sql(
      `UPDATE member SET role = 'viewer', areas = '{settings}' WHERE "organizationId" = $1`,
      [orgId],
    );
    expect((await c.get('/server/ups')).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
    expect(
      (await c.post('/server/ups/action', { action: 'graceful_shutdown', deviceId: 'ups' })).status,
    ).toBe(403);
    expect((await c.post('/server/ups/remove', { id: 'ups' })).status).toBe(403);
    const other = await newCompany();
    expect((await other.client.get('/server/ups')).status).toBe(403);
  });
  it('requires recent authentication for hardware commands and rejects malformed settings', async () => {
    const { client: c, password } = await hostCompany();
    const action = { action: 'command', deviceId: 'ups', command: 'test.battery.start.quick' };
    expect((await c.post('/server/ups/action', action)).body.code).toBe('STEP_UP_REQUIRED');
    expect((await c.post('/server/ups/remove', { id: 'ups' })).body.code).toBe('STEP_UP_REQUIRED');
    await c.post('/me/step-up', { password });
    expect((await c.post('/server/ups/action', action)).body.code).toBe(
      'HOST_AGENT_NOT_CONFIGURED',
    );
    expect(
      (await c.post('/server/ups/action', { action: 'command', deviceId: 'ups' })).status,
    ).toBe(400);
    expect(
      (await c.post('/server/ups/global', { host: 'localhost\nINSTCMD ups load.off' })).status,
    ).toBe(400);
    expect(
      (
        await c.post('/server/ups/save', {
          name: 'ups',
          upsName: 'ups',
          host: 'localhost',
          shutdownBatteryThreshold: 999,
        })
      ).status,
    ).toBe(400);
    expect((await c.get('/server/ups?timeRange=invalid')).status).toBe(400);
  });
});
