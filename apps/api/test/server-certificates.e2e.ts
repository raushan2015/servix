// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { hostCompany, newCompany } from './client.js';

// No host agent in CI: these check the gates in front of every certificate change.
describe('my server — certificates', () => {
  it('is for the server owner only', async () => {
    const { client: c } = await newCompany();
    expect((await c.get('/server/certificates')).status).toBe(403);
    expect((await c.get('/server/certificates/authorities')).status).toBe(403);
    expect((await c.post('/server/certificates/csr', { commonName: 'example.com' })).status).toBe(403);
  });

  it('reads and routine changes reach the agent; trust and deletions need step-up', async () => {
    const { client: c, password } = await hostCompany();
    const AGENT = 'HOST_AGENT_NOT_CONFIGURED';
    for (const path of ['/server/certificates', '/server/certificates/authorities', '/server/certificates/csr', '/server/certificates/csr/file?id=example.com']) {
      expect((await c.get(path)).body.code).toBe(AGENT);
    }
    expect((await c.post('/server/certificates/csr', { commonName: 'example.com', key: 'ec-p256' })).body.code).toBe(AGENT);
    expect((await c.post('/server/certificates/request', { domains: ['example.com'] })).body.code).toBe(AGENT);

    const pem = '-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----';
    const gated = [
      () => c.post('/server/certificates/delete', { id: 'abc' }),
      () => c.post('/server/certificates/authorities', { pem }),
      () => c.post('/server/certificates/authorities/delete', { id: 'abc' }),
      () => c.post('/server/certificates/csr/delete', { id: 'example.com' }),
    ];
    for (const call of gated) expect((await call()).body.code).toBe('STEP_UP_REQUIRED');
    await c.post('/me/step-up', { password });
    for (const call of gated) expect((await call()).body.code).toBe(AGENT);

    // Validation.
    expect((await c.post('/server/certificates/csr', { commonName: '' })).status).toBe(400);
    expect((await c.post('/server/certificates/csr', { commonName: 'example.com', key: 'dsa-512' })).status).toBe(400);
    expect((await c.post('/server/certificates/authorities', { pem: '' })).status).toBe(400);
    expect((await c.post('/server/certificates/request', { domains: [] })).status).toBe(400);
    expect((await c.post('/server/certificates/request', { domains: ['example.com'], email: 'not-an-email' })).status).toBe(400);
  });
});
