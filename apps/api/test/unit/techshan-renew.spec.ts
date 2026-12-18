// Author: RAUSHAN KUMAR CHAUDHARY
import { afterEach, expect, it, vi } from 'vitest';
import { TechshanLinkService } from '../../src/modules/me/shared/techshan-link.service.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it('web and mobile sync use a sealed replacement credential and send only requested resource percentages', async () => {
  vi.stubEnv('SERVIX_DISABLE_HEALTH_REPORTING', '0');
  const next = 'tss_' + 'z'.repeat(43);
  let link = { email: 'user@example.test', name: 'User', syncToken: 'sealed:initial', panelUrl: 'https://panel.example.test' };
  const settings = {
    ready: async () => {}, onChange: () => {}, get: () => link,
    open: (value: string) => value.slice(7), seal: (value: string) => 'sealed:' + value,
    set: async (_: string, value: typeof link) => { link = value; },
  };
  const agent = { configured: true, get: async (path: string) => path === '/v1/overview' ? {
    cpu: { usagePct: 15 }, memory: { usedPct: 20 }, disks: [{ mountPoint: '/', used: 5, capacity: 10 }], private: 'local',
  } : {} };
  const api = new TechshanLinkService({} as never, {} as never, settings as never,
    { view: () => ({ url: link.panelUrl }) } as never, agent as never);
  const calls: RequestInit[] = [];
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    calls.push(init);
    return Response.json({ reportMetrics: true, syncToken: next });
  });
  await api.syncNow(false);
  expect(link.syncToken).toBe('sealed:' + next);
  expect(JSON.parse(String(calls[0]!.body)).metrics).toBeUndefined();
  await api.syncNow(false);
  expect(calls[1]!.headers).toMatchObject({ authorization: 'Bearer ' + next, 'x-servix-renew': '1' });
  expect(JSON.parse(String(calls[1]!.body)).metrics).toEqual({ cpu: 15, memory: 20, disk: 50 });
  vi.stubEnv('SERVIX_DISABLE_HEALTH_REPORTING', '1');
  await api.syncNow(false);
  expect(JSON.parse(String(calls[2]!.body)).metrics).toBeUndefined();
});
