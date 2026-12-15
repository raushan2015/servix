// Author: RAUSHAN KUMAR CHAUDHARY
import { clearAllServersForTest, getActiveServerId, getServers } from './servers';
import {
  TECHSHAN_DEFAULT_URL,
  TechshanApiError,
  clearTechshanForTest,
  getTechshanAccount,
  normalizeTechshanUrl,
  signInTechshan,
  signOutTechshan,
  syncTechshanServers,
  verifyTechshanTwoFactor,
} from './techshan';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('techshan.app mobile sync', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    clearAllServersForTest();
    clearTechshanForTest();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('normalizes URL and signs in, importing servers with panelUrl and updating by remoteServerId', async () => {
    expect(normalizeTechshanUrl()).toBe(TECHSHAN_DEFAULT_URL);
    expect(normalizeTechshanUrl('techshan.test/')).toBe('https://techshan.test');

    let remoteServers = [
      { serverId: 'TS-0001-0000-0000-0000-0001', name: 'Home Lab', panelUrl: 'http://192.168.1.20:3210/', version: 'v1.0.350' },
      { serverId: 'TS-0002-0000-0000-0000-0002', name: 'No Address', panelUrl: '', version: 'v1.0.350' },
    ];

    globalThis.fetch = jest.fn(async (input, init) => {
      const url = String(input);
      if (url === `${TECHSHAN_DEFAULT_URL}/api/mobile/sign-in`) {
        return jsonResponse({
          status: 'signed_in',
          token: 'tsm_token_one_1234567890123456',
          user: { id: 'u1', email: 'raushan@example.com', name: 'Raushan' },
        });
      }
      if (url === `${TECHSHAN_DEFAULT_URL}/api/mobile/servers`) {
        expect((init?.headers as Record<string, string>)?.authorization).toBe('Bearer tsm_token_one_1234567890123456');
        return jsonResponse({ items: remoteServers });
      }
      if (url === `${TECHSHAN_DEFAULT_URL}/api/mobile/session` && init?.method === 'DELETE') {
        return jsonResponse({ ok: true });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    }) as typeof fetch;

    const res = await signInTechshan({ email: 'raushan@example.com', password: 'secret-password' });
    expect(res.status).toBe('signed_in');
    if (res.status !== 'signed_in') throw new Error('expected signed_in');
    expect(res.sync.imported).toHaveLength(1);
    expect(res.sync.skippedCount).toBe(1);
    expect(getTechshanAccount()?.user.email).toBe('raushan@example.com');
    expect(getActiveServerId()).toBe(res.sync.imported[0]!.id);
    expect(getServers()[0]).toMatchObject({
      remoteServerId: 'TS-0001-0000-0000-0000-0001',
      name: 'Home Lab',
      address: 'http://192.168.1.20:3210',
      allowPublicHttp: true,
    });

    // Updating the panel URL or adding a new server on web updates the existing entry without duplicating.
    remoteServers = [
      { serverId: 'TS-0001-0000-0000-0000-0001', name: 'Home Lab Renamed', panelUrl: 'https://lab.example.com', version: 'v1.0.351' },
      { serverId: 'TS-0003-0000-0000-0000-0003', name: 'Office', panelUrl: 'https://office.example.com', version: 'v1.0.351' },
    ];
    const syncedAgain = await syncTechshanServers();
    expect(syncedAgain.imported).toHaveLength(2);
    expect(getServers()).toHaveLength(2);
    expect(getServers().find((s) => s.remoteServerId === 'TS-0001-0000-0000-0000-0001')).toMatchObject({
      name: 'Home Lab Renamed',
      address: 'https://lab.example.com',
    });

    await signOutTechshan();
    expect(getTechshanAccount()).toBeNull();
  });

  it('handles 2FA challenge and session expiry', async () => {
    let expireNext = false;
    globalThis.fetch = jest.fn(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/mobile/sign-in')) {
        return jsonResponse({ status: 'two_factor', token: 'tsm_pending_challenge' });
      }
      if (url.endsWith('/api/mobile/two-factor')) {
        return jsonResponse({
          status: 'signed_in',
          token: 'tsm_full_after_2fa_1234567890',
          user: { id: 'u2', email: 'ann@example.com', name: 'Ann' },
        });
      }
      if (url.endsWith('/api/mobile/servers')) {
        if (expireNext) {
          return jsonResponse({ code: 'UNAUTHENTICATED', message: 'Expired' }, 401);
        }
        return jsonResponse({ items: [] });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    }) as typeof fetch;

    const step1 = await signInTechshan({ email: 'ann@example.com', password: 'pw' });
    expect(step1).toEqual({
      status: 'two_factor',
      token: 'tsm_pending_challenge',
      baseUrl: TECHSHAN_DEFAULT_URL,
    });

    const step2 = await verifyTechshanTwoFactor({ token: 'tsm_pending_challenge', code: '123456' });
    expect(step2.account.user.email).toBe('ann@example.com');
    expect(getTechshanAccount()).not.toBeNull();

    expireNext = true;
    await expect(syncTechshanServers()).rejects.toBeInstanceOf(TechshanApiError);
    expect(getTechshanAccount()).toBeNull();
  });
});
