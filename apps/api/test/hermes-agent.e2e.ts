// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { Client, hostCompany, newCompany, newMember } from './client.js';

describe('Managed Hermes Agent API', () => {
  it('refuses unauthenticated callers and low-permission roles (operator / viewer / non-host)', async () => {
    const anon = new Client();
    expect((await anon.get('/ai-agents/hermes')).status).toBe(401);

    const outsider = await newCompany();
    expect((await outsider.client.get('/ai-agents/hermes')).status).toBe(403);

    const { client: owner, orgId } = await hostCompany();
    const operator = await newMember(orgId, 'operator', 'Ops');
    const viewer = await newMember(orgId, 'viewer', 'Viewer');

    for (const c of [operator.client, viewer.client]) {
      expect((await c.get('/ai-agents/hermes')).status).toBe(403);
      expect((await c.post('/ai-agents/hermes/providers', { provider: 'openrouter', apiKey: 'sk-test' })).status).toBe(403);
      expect((await c.patch('/ai-agents/hermes/model', { provider: 'openrouter', defaultModel: 'openai/gpt-5' })).status).toBe(403);
      expect((await c.del('/ai-agents/hermes/providers/openrouter')).status).toBe(403);
      expect((await c.post('/ai-agents/hermes/sessions/reset', { scope: 'mine' })).status).toBe(403);
      expect((await c.get('/ai-agents/hermes/messaging')).status).toBe(403);
      expect((await c.req('PUT', '/api/v1/ai-agents/hermes/messaging/platforms/telegram', { enabled: true })).status).toBe(403);
      expect((await c.post('/ai-agents/hermes/messaging/gateway', { action: 'start' })).status).toBe(403);
    }

    // Host owner passes RBAC (503 when host agent is not running in test env, never 401/403).
    const ownerRes = await owner.get('/ai-agents/hermes');
    expect([200, 503]).toContain(ownerRes.status);
    expect([200, 503]).toContain((await owner.get('/ai-agents/hermes/messaging')).status);
  });

  it('validates provider keys, local endpoint URLs, model identifiers, and session reset scopes', async () => {
    const { client } = await hostCompany();

    const missingKey = await client.post('/ai-agents/hermes/providers', { provider: 'openrouter' });
    expect(missingKey.status).toBe(400);
    expect(missingKey.body.code).toBe('API_KEY_REQUIRED');

    const missingUrl = await client.post('/ai-agents/hermes/providers', { provider: 'custom' });
    expect(missingUrl.status).toBe(400);
    expect(missingUrl.body.code).toBe('BASE_URL_REQUIRED');

    const badScheme = await client.post('/ai-agents/hermes/providers', { provider: 'custom', baseUrl: 'ftp://127.0.0.1:11434/v1' });
    expect(badScheme.status).toBe(400);
    expect(badScheme.body.code).toBe('VALIDATION_FAILED');

    const badModel = await client.patch('/ai-agents/hermes/model', { provider: 'openrouter', defaultModel: 'bad model name' });
    expect(badModel.status).toBe(400);
    expect(badModel.body.code).toBe('VALIDATION_FAILED');

    const badProvider = await client.del('/ai-agents/hermes/providers/not-a-provider');
    expect(badProvider.status).toBe(400);
    expect(badProvider.body.code).toBe('VALIDATION_FAILED');

    const badReset = await client.post('/ai-agents/hermes/sessions/reset', { scope: 'other' });
    expect(badReset.status).toBe(400);
    expect(badReset.body.code).toBe('VALIDATION_FAILED');

    const badPlat = await client.req('PUT', '/api/v1/ai-agents/hermes/messaging/platforms/BAD!', { enabled: true });
    expect(badPlat.status).toBe(400);
    expect(badPlat.body.code).toBe('VALIDATION_FAILED');

    const badEnvKey = await client.req('PUT', '/api/v1/ai-agents/hermes/messaging/platforms/telegram', { env: { bad_key: '123' } });
    expect(badEnvKey.status).toBe(400);
    expect(badEnvKey.body.code).toBe('VALIDATION_FAILED');

    const badGateway = await client.post('/ai-agents/hermes/messaging/gateway', { action: 'destroy' });
    expect(badGateway.status).toBe(400);
    expect(badGateway.body.code).toBe('VALIDATION_FAILED');

    const badPairing = await client.post('/ai-agents/hermes/messaging/pairing/approve', { platform: 'telegram', code: 'x' });
    expect(badPairing.status).toBe(400);
    expect(badPairing.body.code).toBe('VALIDATION_FAILED');
  });
});
