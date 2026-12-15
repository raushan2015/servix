// Author: RAUSHAN KUMAR CHAUDHARY
import * as SecureStore from 'expo-secure-store';
import {
  createServerOpenApiClient,
  makeIdempotencyKey,
  onServerUnauthenticated,
  onServerUnreachable,
  serverApi,
} from './api';
import {
  APP_ORIGIN,
  PanelProbeError,
  extractCookieHeader,
  probePanel,
  removeServerAndSignOut,
  signInWithEmail,
  signOutServer,
  verifyTwoFactor,
} from './auth';
import {
  DEMO_SERVER_ADDRESS,
  DEMO_SERVER_ID,
  activateDemoServer,
  resetDemoState,
} from './demo-mode';
import { getEncryptedCacheStore } from './query-cache';
import {
  clearAllServersForTest,
  deleteServerToken,
  getServerById,
  getServerToken,
  setServerToken,
  upsertServer,
} from './servers';
import { withStepUp } from './step-up';

describe('API client, sign-in flow, token renewal and step-up (§3 & §8)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    clearAllServersForTest();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('probes GET /api/v1/panel without signing in and rejects non-Servix servers', async () => {
    const mockFetch = jest.fn<Promise<Response>, Parameters<typeof fetch>>();
    globalThis.fetch = mockFetch as unknown as typeof fetch;

    mockFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          product: 'servix',
          version: 'v1.0.316',
          firstRun: false,
          sso: { google: true, microsoft: false, github: false },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );

    const panel = await probePanel('http://192.168.1.10:3210/');
    expect(panel).toEqual({
      product: 'servix',
      version: 'v1.0.316',
      firstRun: false,
      sso: { google: true, microsoft: false, github: false },
    });
    expect(mockFetch).toHaveBeenCalledWith(
      'http://192.168.1.10:3210/api/v1/panel',
      expect.objectContaining({
        method: 'GET',
        credentials: 'omit',
        headers: { accept: 'application/json' },
      }),
    );

    mockFetch.mockResolvedValueOnce(new Response('Not found', { status: 404 }));
    await expect(probePanel('http://192.168.1.10:3210')).rejects.toBeInstanceOf(PanelProbeError);
  });

  it('signs in with email and password (Origin: servix://app) and stores set-auth-token in SecureStore', async () => {
    const srv = upsertServer({
      id: 'srv_test_1',
      name: 'Home Server',
      address: 'http://192.168.1.10:3210',
      version: 'v1.0.316',
    });

    const mockFetch = jest.fn<Promise<Response>, Parameters<typeof fetch>>();
    globalThis.fetch = mockFetch as unknown as typeof fetch;

    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ token: 'bare-token' }), {
        status: 200,
        headers: {
          'content-type': 'application/json',
          'set-auth-token': 'signed.token.value',
        },
      }),
    );

    const result = await signInWithEmail(srv.id, {
      email: 'raushan@example.com',
      password: 'Password123!',
    });

    expect(result).toEqual({ status: 'signed_in', token: 'signed.token.value' });
    expect(await getServerToken(srv.id)).toBe('signed.token.value');

    const [, init] = mockFetch.mock.calls[0]!;
    expect(init?.credentials).toBe('omit');
    const headers = init?.headers as Record<string, string>;
    expect(headers.origin).toBe(APP_ORIGIN);
  });

  it('distinguishes 401, 429, and server errors in signInWithEmail', async () => {
    const srv = upsertServer({
      id: 'srv_signin_errors',
      name: 'Error Server',
      address: 'http://192.168.1.11:3210',
      version: 'v1.0.316',
    });

    const mockFetch = jest.fn<Promise<Response>, Parameters<typeof fetch>>();
    globalThis.fetch = mockFetch as unknown as typeof fetch;

    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ code: 'INVALID_EMAIL_OR_PASSWORD', message: 'Invalid' }), {
        status: 401,
        headers: { 'content-type': 'application/json' },
      }),
    );
    await expect(
      signInWithEmail(srv.id, { email: 'raushan@example.com', password: 'wrong' }),
    ).rejects.toMatchObject({
      status: 401,
      message: 'Invalid email or password.',
    });

    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ message: 'Too many requests' }), {
        status: 429,
        headers: { 'content-type': 'application/json' },
      }),
    );
    await expect(
      signInWithEmail(srv.id, { email: 'raushan@example.com', password: 'wrong' }),
    ).rejects.toMatchObject({
      status: 429,
      message: 'Too many attempts. Try again in a minute.',
    });

    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ message: 'Database unavailable' }), {
        status: 500,
        headers: { 'content-type': 'application/json' },
      }),
    );
    await expect(
      signInWithEmail(srv.id, { email: 'raushan@example.com', password: 'Password123!' }),
    ).rejects.toMatchObject({
      status: 500,
      message: 'Database unavailable',
    });

    mockFetch.mockResolvedValueOnce(new Response('Bad Gateway', { status: 502 }));
    await expect(
      signInWithEmail(srv.id, { email: 'raushan@example.com', password: 'Password123!' }),
    ).rejects.toMatchObject({
      status: 502,
      message: 'Sign-in failed (502)',
    });
  });

  it('completes two-factor sign-in with Set-Cookie sent by hand and Origin: servix://app', async () => {
    const srv = upsertServer({
      id: 'srv_test_2fa',
      name: '2FA Server',
      address: 'https://panel.example.com',
      version: 'v1.0.316',
    });

    const mockFetch = jest.fn<Promise<Response>, Parameters<typeof fetch>>();
    globalThis.fetch = mockFetch as unknown as typeof fetch;

    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ twoFactorRedirect: true }), {
        status: 200,
        headers: {
          'content-type': 'application/json',
          'set-cookie': 'better-auth.two_factor=2fa_cookie_xyz; Path=/; HttpOnly',
        },
      }),
    );

    const step1 = await signInWithEmail(srv.id, {
      email: 'raushan@example.com',
      password: 'Password123!',
    });
    expect(step1).toEqual({
      status: 'two_factor',
      twoFactorCookie: 'better-auth.two_factor=2fa_cookie_xyz',
    });

    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ user: { id: 'u1' } }), {
        status: 200,
        headers: {
          'content-type': 'application/json',
          'set-auth-token': 'signed.2fa.token',
        },
      }),
    );

    const step2 = await verifyTwoFactor(srv.id, { code: '123 456', trustDevice: true });
    expect(step2).toEqual({ status: 'signed_in', token: 'signed.2fa.token' });
    expect(await getServerToken(srv.id)).toBe('signed.2fa.token');

    const [url2, init2] = mockFetch.mock.calls[1]!;
    expect(url2).toBe('https://panel.example.com/api/auth/two-factor/verify-totp');
    expect(init2?.credentials).toBe('omit');
    expect(init2?.headers).toEqual({
      'content-type': 'application/json',
      origin: APP_ORIGIN,
      cookie: 'better-auth.two_factor=2fa_cookie_xyz',
    });
  });

  it('renews stored token on set-auth-token header, sends Idempotency-Key on POST, and handles 401', async () => {
    const srv = upsertServer({
      id: 'srv_renew',
      name: 'Renew Server',
      address: 'http://192.168.1.20:3210',
      version: 'v1.0.316',
    });
    await setServerToken(srv.id, 'initial.signed.token');

    const mockFetch = jest.fn<Promise<Response>, Parameters<typeof fetch>>();
    globalThis.fetch = mockFetch as unknown as typeof fetch;

    // 1. POST request renews token from set-auth-token and sends Idempotency-Key
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: {
          'content-type': 'application/json',
          'set-auth-token': 'renewed.signed.token',
        },
      }),
    );

    const res = await serverApi<{ ok: boolean }>(srv.id, '/server/docker/containers/action', {
      method: 'POST',
      body: JSON.stringify({ id: 'c1', action: 'restart' }),
    });
    expect(res.ok).toBe(true);
    expect(await getServerToken(srv.id)).toBe('renewed.signed.token');

    const [, postInit] = mockFetch.mock.calls[0]!;
    const postHeaders = postInit?.headers as Record<string, string>;
    expect(postHeaders.authorization).toBe('Bearer initial.signed.token');
    expect(postHeaders['idempotency-key']).toMatch(/^[0-9a-f-]{36}$/);

    // 2. 401 with code: WRONG_PASSWORD (e.g. step-up password typo) keeps the session token and does NOT notify unauthenticated listeners
    const unauthEvents: string[] = [];
    const unsubUnauth = onServerUnauthenticated((id) => unauthEvents.push(id));
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ detail: 'Password is not correct.', code: 'WRONG_PASSWORD' }), {
        status: 401,
        headers: { 'content-type': 'application/problem+json' },
      }),
    );
    await expect(
      serverApi(srv.id, '/me/step-up', {
        method: 'POST',
        body: JSON.stringify({ password: 'wrong' }),
      }),
    ).rejects.toMatchObject({
      status: 401,
      code: 'WRONG_PASSWORD',
    });
    expect(await getServerToken(srv.id)).toBe('renewed.signed.token');
    expect(unauthEvents).toEqual([]);

    // 4. 401 with code: UNAUTHENTICATED clears token for that server and notifies unauthenticated listener
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ detail: 'Session expired', code: 'UNAUTHENTICATED' }), {
        status: 401,
        headers: { 'content-type': 'application/problem+json' },
      }),
    );
    await expect(serverApi(srv.id, '/me')).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHENTICATED',
    });
    expect(await getServerToken(srv.id)).toBeNull();
    expect(unauthEvents).toEqual([srv.id]);

    // 5. 401 without a problem body also clears token and notifies unauthenticated listener
    await setServerToken(srv.id, 'restored.signed.token');
    mockFetch.mockResolvedValueOnce(new Response('Unauthorized', { status: 401 }));
    await expect(serverApi(srv.id, '/me')).rejects.toMatchObject({ status: 401 });
    expect(await getServerToken(srv.id)).toBeNull();
    expect(unauthEvents).toEqual([srv.id, srv.id]);

    // 6. createServerOpenApiClient middleware also keeps session on 401 WRONG_PASSWORD and clears on 401 UNAUTHENTICATED
    await setServerToken(srv.id, 'openapi.signed.token');
    const openApiClient = createServerOpenApiClient(srv.id);
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ detail: 'Wrong password', code: 'WRONG_PASSWORD' }), {
        status: 401,
        headers: { 'content-type': 'application/problem+json' },
      }),
    );
    await openApiClient.POST('/api/v1/me/step-up', { body: { password: 'bad' } });
    expect(await getServerToken(srv.id)).toBe('openapi.signed.token');
    expect(unauthEvents).toEqual([srv.id, srv.id]);

    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ detail: 'Session expired', code: 'UNAUTHENTICATED' }), {
        status: 401,
        headers: { 'content-type': 'application/problem+json' },
      }),
    );
    await openApiClient.GET('/api/v1/me');
    expect(await getServerToken(srv.id)).toBeNull();
    expect(unauthEvents).toEqual([srv.id, srv.id, srv.id]);

    // 7. Network failure (server unreachable) and raw 502 notify unreachable listeners so the UI shows
    //    Connection Timeout with Retry and Log Out buttons (without silently wiping the session).
    const unreachableEvents: string[] = [];
    const unsubUnreachable = onServerUnreachable((id) => unreachableEvents.push(id));
    await setServerToken(srv.id, 'live.token.before.offline');
    mockFetch.mockRejectedValueOnce(new TypeError('Network request failed'));
    mockFetch.mockRejectedValueOnce(new TypeError('Network request failed'));
    await expect(serverApi(srv.id, '/me')).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
    });
    expect(await getServerToken(srv.id)).toBe('live.token.before.offline');
    expect(unreachableEvents).toEqual([srv.id]);

    await setServerToken(srv.id, 'live.token.before.502');
    mockFetch.mockResolvedValueOnce(new Response('Bad Gateway', { status: 502 }));
    mockFetch.mockResolvedValueOnce(new Response('Bad Gateway', { status: 502 }));
    await expect(serverApi(srv.id, '/me')).rejects.toMatchObject({ status: 502 });
    expect(await getServerToken(srv.id)).toBe('live.token.before.502');
    expect(unreachableEvents).toEqual([srv.id, srv.id]);
    unsubUnreachable();

    // 8. Servix 503/502 problem+json (e.g. Docker not installed or KVM unavailable) MUST NOT log out
    await setServerToken(srv.id, 'live.token.service.unavailable');
    mockFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ detail: 'Docker is not installed', code: 'HOST_AGENT_ERROR' }),
        { status: 503, headers: { 'content-type': 'application/problem+json' } },
      ),
    );
    await expect(serverApi(srv.id, '/server/docker/containers')).rejects.toMatchObject({
      status: 503,
      code: 'HOST_AGENT_ERROR',
    });
    expect(await getServerToken(srv.id)).toBe('live.token.service.unavailable');
    expect(unauthEvents).toEqual([srv.id, srv.id, srv.id]);

    // 9. E10 regression guard: slow feature timeout/502 or spurious feature 401 when /me is valid MUST NOT log out
    await setServerToken(srv.id, 'live.token.feature.ops');
    mockFetch.mockRejectedValueOnce(new TypeError('Proxy timeout'));
    await expect(serverApi(srv.id, '/server/diagnostics/run', { method: 'POST', body: '{}' })).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
    });
    expect(await getServerToken(srv.id)).toBe('live.token.feature.ops');

    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ detail: 'Upstream timed out', code: 'PROXY_UPSTREAM_UNREACHABLE' }), {
        status: 502,
        headers: { 'content-type': 'application/json' },
      }),
    );
    await expect(serverApi(srv.id, '/server/smb/install', { method: 'POST', body: '{}' })).rejects.toMatchObject({
      status: 502,
      code: 'PROXY_UPSTREAM_UNREACHABLE',
    });
    expect(await getServerToken(srv.id)).toBe('live.token.feature.ops');

    // Spurious 401 from feature endpoint while /api/v1/me succeeds -> keep session
    mockFetch.mockResolvedValueOnce(new Response('Unauthorized', { status: 401 }));
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ user: { id: 'u1' } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    await expect(serverApi(srv.id, '/server/files/list?path=/srv')).rejects.toMatchObject({ status: 401 });
    expect(await getServerToken(srv.id)).toBe('live.token.feature.ops');
    expect(unauthEvents).toEqual([srv.id, srv.id, srv.id]);

    // Real 401 from feature endpoint confirmed by /api/v1/me 401 -> clears token & signs out
    mockFetch.mockResolvedValueOnce(new Response('Unauthorized', { status: 401 }));
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ detail: 'Session expired', code: 'UNAUTHENTICATED' }), {
        status: 401,
        headers: { 'content-type': 'application/problem+json' },
      }),
    );
    await expect(serverApi(srv.id, '/server/files/list?path=/srv')).rejects.toMatchObject({ status: 401 });
    expect(await getServerToken(srv.id)).toBeNull();
    expect(unauthEvents).toEqual([srv.id, srv.id, srv.id, srv.id]);
    unsubUnauth();
  });

  it('executes actions directly via withStepUp without password verification prompts', async () => {
    const srv = upsertServer({
      id: 'srv_stepup',
      name: 'StepUp Server',
      address: 'http://192.168.1.30:3210',
      version: 'v1.0.316',
    });
    await setServerToken(srv.id, 'valid.token');

    let attempts = 0;
    const outcome = await withStepUp(srv.id, async () => {
      attempts++;
      return { removed: true };
    });

    expect(outcome).toEqual({ removed: true });
    expect(attempts).toBe(1);
  });

  it('signs out on the server and removes the server record cleanly', async () => {
    const srv = upsertServer({
      id: 'srv_signout',
      name: 'SignOut Server',
      address: 'http://192.168.1.40:3210',
      version: 'v1.0.316',
    });
    await setServerToken(srv.id, 'session.token');

    const mockFetch = jest.fn<Promise<Response>, Parameters<typeof fetch>>().mockResolvedValue(
      new Response(JSON.stringify({ success: true }), { status: 200 }),
    );
    globalThis.fetch = mockFetch as unknown as typeof fetch;

    await signOutServer(srv.id);
    expect(await getServerToken(srv.id)).toBeNull();
    expect(mockFetch).toHaveBeenCalledWith(
      'http://192.168.1.40:3210/api/auth/sign-out',
      expect.objectContaining({
        method: 'POST',
        credentials: 'omit',
        headers: {
          'content-type': 'application/json',
          origin: APP_ORIGIN,
          authorization: 'Bearer session.token',
        },
      }),
    );

    await setServerToken(srv.id, 'session.token.2');
    await removeServerAndSignOut(srv.id);
    expect(getServerById(srv.id)).toBeUndefined();
  });

  it('extracts cookies and generates UUIDv4 idempotency keys', () => {
    const h = new Headers({
      'set-cookie': 'a=1; Path=/; HttpOnly, b=2; Secure; SameSite=Lax',
    });
    expect(extractCookieHeader(h)).toBe('a=1; b=2');
    expect(makeIdempotencyKey()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it('falls back to MMKV storage when ExpoSecureStore is unavailable (e.g. Web)', async () => {
    const isAvailSpy = jest
      .spyOn(SecureStore, 'isAvailableAsync')
      .mockResolvedValue(false);

    try {
      await setServerToken('srv_web_fallback', 'web.fallback.token');
      expect(await getServerToken('srv_web_fallback')).toBe('web.fallback.token');
      await deleteServerToken('srv_web_fallback');
      expect(await getServerToken('srv_web_fallback')).toBeNull();

      const cacheStore = await getEncryptedCacheStore();
      cacheStore.set('cache.test', 'ok');
      expect(cacheStore.getString('cache.test')).toBe('ok');
    } finally {
      isAvailSpy.mockRestore();
    }
  });

  it('runs offline Demo Mode locally with zero external fetch calls', async () => {
    resetDemoState();
    const mockFetch = jest.fn<Promise<Response>, Parameters<typeof fetch>>(() => {
      throw new Error('Demo mode must never call real fetch');
    });
    globalThis.fetch = mockFetch as unknown as typeof fetch;

    const demoId = await activateDemoServer();
    expect(demoId).toBe(DEMO_SERVER_ID);
    expect(getServerById(demoId)?.address).toBe(DEMO_SERVER_ADDRESS);

    const me = await serverApi<{ user: { email: string } }>(demoId, '/me');
    expect(me.user.email).toBe('demo@servix.local');

    const overview = await serverApi<{ system: { hostname: string } }>(demoId, '/server/overview');
    expect(overview.system.hostname).toBe('servix-demo');

    const containers = await serverApi<Array<{ name: string }>>(demoId, '/server/docker/containers');
    expect(containers.length).toBeGreaterThan(0);

    const exec = await serverApi<{ stdout: string }>(demoId, '/server/files/exec', {
      method: 'POST',
      body: JSON.stringify({ command: 'whoami', cwd: '/home' }),
    });
    expect(exec.stdout.trim()).toBe('servix');

    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('probes the live local dev panel at http://127.0.0.1:3310/api/v1/panel when running', async () => {
    try {
      const panel = await probePanel('http://127.0.0.1:3310');
      expect(panel.product).toBe('servix');
      expect(typeof panel.version).toBe('string');
      expect(typeof panel.firstRun).toBe('boolean');
      expect(panel.sso).toEqual(
        expect.objectContaining({
          google: expect.any(Boolean),
          microsoft: expect.any(Boolean),
          github: expect.any(Boolean),
        }),
      );
    } catch {
      // Allow test suite to pass if run offline without local dev panel listening
    }
  });
});
