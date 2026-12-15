// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { hostCompany, newCompany } from './client.js';

describe('systems', () => {
  it('serves overview, resources and events for a new company', async () => {
    const { client: c } = await newCompany();
    const overview = (await c.get('/systems/overview')).body;
    expect(overview.services).toEqual({ online: 0, total: 0, warning: 0, offline: 0 });
    expect(overview.environments).toBeUndefined();

    const res = (await c.get('/systems/resources')).body;
    expect(res.cpu.cores).toBeGreaterThan(0);
    expect(res.memory.totalGb).toBeGreaterThan(0);
    expect(res.disk.pct).toBeGreaterThanOrEqual(0);

    expect((await c.get('/systems/events?limit=5')).body).toEqual([]);
    expect((await c.get('/systems/services')).body).toEqual([]);
  });

  it('404s unknown services and rejects bad keys', async () => {
    const { client: c } = await newCompany();
    expect((await c.get('/systems/services/control-plane-api')).status).toBe(404);
    expect((await c.post('/systems/services/control-plane-api/health-check')).status).toBe(404);
    expect((await c.get('/systems/services/Bad%20Key')).status).toBe(400);
  });

  it('restarts a service container only for the server owner, and only services with their own container', async () => {
    const { client: plain } = await newCompany();
    expect((await plain.post('/systems/services/postgresql/restart')).status).toBe(403);
    const { client: c } = await hostCompany();
    expect((await c.post('/systems/services/postgresql/restart')).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
    expect((await c.post('/systems/services/authentication/restart')).body.code).toBe('NOT_RESTARTABLE');
    expect((await c.post('/systems/services/no-such-service/restart')).status).toBe(404);
    expect((await c.post('/systems/services/Bad%20Key/restart')).status).toBe(400);
  });
});
