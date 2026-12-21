// Author: RAUSHAN KUMAR CHAUDHARY
import { createHash, randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { expect, it, vi } from 'vitest';
import { containerTransferSchema } from '@servix/validation';
import { RequestContextStore } from '../../src/core/context/request-context.js';
import { ContainerMoveService } from '../../src/modules/compute/migration/container-move.service.js';
import { ContainerReceiverService, containerScopes } from '../../src/modules/compute/migration/container-receiver.service.js';

const id = 'a'.repeat(64);
const info = { name: 'notes', arch: 'amd64', image: 'sha256:' + 'b'.repeat(64), imageBytes: 4194304, startedAt: 'now',
  cpuMillicores: 500, memoryBytes: 268435456, pidsLimit: 64, ports: {} };
const settings = { Env: ['DEMO_VALUE=test value=1'], Cmd: ['node', 'app'], Entrypoint: null, User: '', WorkingDir: '',
  CapDrop: [], ReadonlyRootfs: false, RestartPolicy: { Name: 'no', MaximumRetryCount: 0 } };
const cfg = { configRevision: 3, resourceSharingEnabled: true, consumptionEnabled: true, mode: 'manual',
  allowedProviders: [], migrationEnabled: true };
const peer = { id: 'destination', outboundPermissions: containerScopes, peerInstallationId: 'dest' };
const identity = { organizationId: 'org', installationId: 'source' };

function fixture(failure?: string) {
  const archive = Buffer.alloc(1200000, 7);
  const steps: string[] = [];
  const chunks: Buffer[] = [];
  const stop = vi.fn(async () => { steps.push('stop'); return { stopped: true }; });
  const update = vi.fn(async () => ({}));
  const get = vi.fn(async (path: string) => path.includes('settings') ? { info, settings } : info);
  const service = Object.assign(Object.create(ContainerMoveService.prototype), {
    prisma: {
      computeSchedulerConfig: { findUniqueOrThrow: async () => cfg }, computeContributionPolicy: { findUnique: async () => null },
      connectPeer: { findFirstOrThrow: async () => peer }, computeMigration: { update },
    },
    host: { run: stop, agent: { get, streamGet: async () => Readable.from([archive.subarray(0, 400000), archive.subarray(400000)]) } },
    client: { callTrustedPeer: async ({ body }: { body: { container: unknown } }) => {
      const frame = containerTransferSchema.parse(body.container);
      steps.push(frame.action);
      if (frame.action === 'chunk') {
        expect(frame.offset).toBe(Buffer.concat(chunks).length);
        chunks.push(Buffer.from(frame.data, 'base64'));
      } else if (frame.action === 'launch') {
        expect(frame.digest).toBe(createHash('sha256').update(archive).digest('hex'));
        expect(frame.settings).toEqual(settings);
        expect(Buffer.concat(chunks).equals(archive)).toBe(true);
      } else expect(JSON.stringify(body)).not.toContain('DEMO_VALUE');
      return { data: { accepted: frame.action !== failure, action: frame.action } };
    } },
  });
  const execute = (delegatedFromPeerId?: string) => RequestContextStore.run({
    requestId: 'req', role: 'owner', organizationId: 'org', hostOwner: true, userId: 'admin', delegatedFromPeerId,
  }, () => service.execute(identity, peer, { id: randomUUID(), targetId: id, organizationId: 'org', configRevision: 3 }));
  return { steps, get, stop, update, execute };
}

it('moves the image in order and sends the environment before destination startup and source shutdown', async () => {
  const f = fixture();
  await f.execute();
  expect(f.steps).toEqual(['begin', 'chunk', 'chunk', 'launch', 'commit', 'stop']);
  expect(JSON.stringify(f.update.mock.calls, (_, v) => typeof v === 'bigint' ? v.toString() : v)).not.toContain('DEMO_VALUE');
  expect(JSON.stringify(f.stop.mock.calls)).not.toContain('DEMO_VALUE');
});

it.each(['begin', 'chunk', 'launch', 'commit'])('leaves the source running when %s is not confirmed', async step => {
  const f = fixture(step);
  await expect(f.execute()).rejects.toThrow(/confirm/);
  expect(f.stop).not.toHaveBeenCalled();
});

it('blocks delegated requests before reading any private settings', async () => {
  const f = fixture();
  await expect(f.execute('remote')).rejects.toThrow(/local Docker/);
  expect(f.get).not.toHaveBeenCalled();
});

it('requires both Docker and migration permissions and explicit destination opt-in', async () => {
  const host = { run: vi.fn() };
  const receiver = Object.assign(Object.create(ContainerReceiverService.prototype), {
    identity: { hostOwnerOrgId: async () => 'org' }, scheduler: { ensureConfig: async () => cfg }, host,
    prisma: { computeReservation: { findFirst: async () => null }, computeContributionPolicy: { findUnique: async () => null },
      computePeerGrant: { findUnique: async () => null } },
  });
  const receive = (scopes: string[]) => receiver.receive({ identity, peer: { ...peer, inboundPermissions: scopes } },
    randomUUID(), { action: 'begin', info });
  await expect(receive(['compute:workloads:execute'])).rejects.toThrow(/access/);
  await expect(receive(containerScopes)).rejects.toThrow(/Enable sharing/);
  expect(host.run).not.toHaveBeenCalled();
});
