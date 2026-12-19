// Author: RAUSHAN KUMAR CHAUDHARY
import { CiLeasesService } from '../src/modules/compute/ci/ci-leases.service.js';
import { describe, expect, it, vi } from 'vitest';
import { hostCompany, newMember } from './client.js';

describe('local GitHub builds', () => {
  const path = '/compute/github-builds';
  const settings = { enabled: true, revision: 0, repositories: ['example/project'], replaceLegacy: false, configureDefaults: false };
  it('requires the local owner and validates settings before contacting the host', async () => {
    const { client, orgId, password } = await hostCompany();
    const admin = await newMember(orgId, 'admin');
    for (const uri of [path, path + '/repositories']) {
      expect((await admin.client.get(uri)).status).toBe(403);
      expect((await client.get(uri)).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
    }
    expect((await client.post(path, settings)).body.code).toBe('STEP_UP_REQUIRED');
    expect((await client.post('/me/step-up', { password })).status).toBe(200);
    for (const repositories of [[], ['../outside'], ['owner/..'], ['owner/name?token'], ['a/b', 'A/B']]) {
      expect((await client.post(path, { ...settings, repositories })).status).toBe(400);
    }
    expect((await client.post(path, { ...settings, token: 'secret' })).status).toBe(400);
    expect((await client.post(path, settings)).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
  });
});

it('uses the normal Compute ledger, renews only a matching local lease and honors the sharing switch', async () => {
  const demand = { orgId: 'owner', request: 'request-id', cores: 4, leaseId: '', expires: 0, finished: false };
  const cfg = { resourceSharingEnabled: true };
  const policy = { enabled: true, mode: 'dynamic', allowedWorkloadCategories: ['batch'], allowedRuntimes: ['restricted_host'],
    maxCpuMillicores: 4000, maxPids: 32, maxStorageBytes: 50n * 2n ** 30n, maxMemoryBytes: 8n * 2n ** 30n };
  const row = { requestingInstallationId: 'local', destinationInstallationId: 'local', workloadCategory: 'batch', state: 'accepted',
    expiresAt: new Date(Date.now() + 180000) };
  const db = { computeContributionPolicy: { findUnique: async () => policy }, computeSchedulerConfig: { findUnique: async () => cfg },
    computeReservation: { findFirst: async () => row } };
  const agent = { get: async () => ({ demand }), post: vi.fn(async () => ({ accepted: true })) };
  const create = { execute: vi.fn(async () => ({ id: 'lease', state: 'accepted', expiresAt: row.expiresAt.toISOString() })) };
  const renew = { executeInternal: vi.fn(async () => ({ expiresAt: row.expiresAt.toISOString() })) };
  const release = { executeInternal: vi.fn() };
  const capacity = { eligible: true, enforceableCpuMillicores: 3550, enforceableMemoryBytes: 8 * 2 ** 30, eligibleStorageBytes: 50 * 2 ** 30 };
  const service = new CiLeasesService(agent as never, db as never, { hostOwnerOrgId: async () => 'owner' } as never,
    { refreshLocalSnapshot: async () => ({ capacity }) } as never, create as never, renew as never, release as never);
  await service.sync();
  expect(create.execute).toHaveBeenCalledWith({ orgId: 'owner', input: expect.objectContaining({
    cpuMillicores: 3300, pidsLimit: 32, workloadCategory: 'batch', runtime: 'restricted_host', leaseSeconds: 180,
  }) });
  expect(agent.post).toHaveBeenLastCalledWith('/v1/ci/lease', expect.objectContaining({ leaseId: 'lease', cores: 4 }));
  demand.leaseId = 'lease';
  await service.sync();
  expect(renew.executeInternal).toHaveBeenCalledWith('lease', 'owner', { leaseSeconds: 180 });
  cfg.resourceSharingEnabled = false;
  await service.sync();
  expect(agent.post).toHaveBeenLastCalledWith('/v1/ci/lease', expect.objectContaining({ stop: true }));
  expect(release.executeInternal).not.toHaveBeenCalled();
  demand.finished = true;
  await service.sync();
  expect(release.executeInternal).toHaveBeenCalledWith('lease', 'owner');
  expect(renew.executeInternal).toHaveBeenCalledOnce();
});
