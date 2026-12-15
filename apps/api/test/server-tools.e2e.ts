// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { hostCompany, newCompany, sql } from './client.js';

// No host agent in CI: these check the gates in front of My Server › Settings › Server Tools.
describe('my server — server tools', () => {
  it('the checklist is read by the owner and by a viewer, never by another company', async () => {
    const { client: c, orgId } = await hostCompany();
    expect((await c.get('/server/settings/tools')).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
    await sql(`UPDATE member SET role = 'viewer', areas = '{docker,vms,files,storage,smb,settings}' WHERE "organizationId" = $1`, [orgId]);
    expect((await c.get('/server/settings/tools')).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
    expect((await c.post('/server/settings/tools/install', { keys: ['rsync'] })).status).toBe(403);

    const tenant = await newCompany();
    expect((await tenant.client.get('/server/settings/tools')).status).toBe(403);
  });

  it('installing needs the password again', async () => {
    const { client: c, password } = await hostCompany();
    expect((await c.post('/server/settings/tools/install', { keys: ['rsync', 'zfs'] })).body.code).toBe('STEP_UP_REQUIRED');
    await c.post('/me/step-up', { password });
    expect((await c.post('/server/settings/tools/install', { keys: ['rsync', 'zfs'] })).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
  });
});
