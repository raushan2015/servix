// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { hostCompany, sql } from './client.js';

describe('host resource policy', () => {
  const path = '/server/resource-manager';
  const policy = {
    revision: 0, enabled: false, reserveMiB: 2048, cpuThresholdPct: 80,
    backgroundCpuPct: 100, backgroundMemoryMiB: 2048, idleMinutes: 30,
    deferTagged: true, units: ['servix-batch-build.service'], apps: [],
  };

  it('checks owner permission, password confirmation and safe targets before forwarding', async () => {
    const { client, orgId, password } = await hostCompany();
    expect((await client.get(path)).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
    expect((await client.post(path, policy)).body.code).toBe('STEP_UP_REQUIRED');
    expect((await client.post('/me/step-up', { password })).status).toBe(200);
    for (const invalid of [{ units: ['servix-api.service'] }, { apps: ['postgres'] }, { idleMinutes: 0 }, { reserveMiB: -1 }]) {
      expect((await client.post(path, { ...policy, ...invalid })).status).toBe(400);
    }
    expect((await client.post(path, policy)).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
    await sql(`UPDATE member SET role = 'viewer', areas = '{settings}' WHERE "organizationId" = $1`, [orgId]);
    expect((await client.post(path, policy)).status).toBe(403);
  });
});
