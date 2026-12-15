// Author: RAUSHAN KUMAR CHAUDHARY
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ComputeCgroupManager } from '../src/compute/cgroups/cgroup-manager.js';
import { pathAbsent } from '../src/compute/isolation/workspace.js';
import { DockerWorkloadDriver } from '../src/compute/runtime/docker-driver.js';
import * as docker from '../src/compute/runtime/docker-inspect.js';
import { DockerImagePreparer } from '../src/compute/runtime/image-preparer.js';

// The driver and the workspace deletion guard must observe the same mount table.
const mounts = vi.hoisted(() => new Map<string, string>());
const extraMounts = vi.hoisted(() => new Set<string>());
const busy = vi.hoisted(() => new Set<string>());
vi.mock('node:child_process', async (original) => ({
  ...(await original<typeof import('node:child_process')>()),
  spawn: () => {
    throw new Error('No subprocesses in restart tests');
  },
  execFile(cmd: string, args: string[], ...rest: unknown[]) {
    const done = rest.at(-1) as (error: Error | null) => void;
    const dir = args.at(-1)!;
    if (cmd === 'mount') mounts.set(dir, args.at(-2)!);
    else if (cmd === 'umount' && busy.has(dir)) return done(new Error('busy'));
    else if (cmd !== 'umount' || !mounts.delete(dir))
      return done(new Error('unexpected operation'));
    done(null);
  },
}));
vi.mock('node:fs/promises', async (original) => {
  const fs = await original<typeof import('node:fs/promises')>();
  const limits: Record<string, string> = {
    'cpu.max': '20000 100000',
    'memory.max': '33554432',
    'memory.swap.max': '0',
    'pids.max': '12',
  };
  return {
    ...fs,
    chown: vi.fn(),
    async lstat(path: string) {
      if (path.startsWith('/sys/fs/cgroup/'))
        throw Object.assign(new Error('removed'), { code: 'ENOENT' });
      return fs.lstat(path);
    },
    stat: (path: string) =>
      /^\/proc\/(1|self)\/ns\/mnt$/.test(path) ? { ino: 1, dev: 1 } : fs.stat(path),
    async readFile(path: string, encoding: BufferEncoding) {
      if (path === '/proc/self/mountinfo')
        return [
          '1 0 0:1 / / rw - ext4 root rw',
          ...Array.from(mounts, ([dir, source]) => `2 1 0:2 / ${dir} rw - tmpfs ${source} rw`),
          ...extraMounts,
        ].join('\n');
      if (path.startsWith('/sys/fs/cgroup/')) return limits[basename(path)];
      return fs.readFile(path, encoding);
    },
  };
});
vi.mock('../src/compute/runtime/docker-inspect.js', async (original) => ({
  ...(await original<typeof import('../src/compute/runtime/docker-inspect.js')>()),
  dockerCommand: vi.fn(),
  dockerCommandOk: vi.fn(),
  inspectContainer: vi.fn(),
  removeContainer: vi.fn(),
  discoverContainers: vi.fn(),
}));

const id = 'restart-test';
const containerId = 'a'.repeat(64);
const digest = 'sha256:' + 'b'.repeat(64);
const spec = {
  allocationId: id,
  image: 'alpine@' + digest,
  env: { TEST_KEY: 'example' },
  cpuMillicores: 200,
  memoryBytes: 32 * 1024 ** 2,
  pidsLimit: 12,
  maxStorageBytes: 8 * 1024 ** 2,
  maxLogBytes: 4096,
  maxDurationSec: 60,
};

describe('interrupted Docker allocation recovery', () => {
  let root: string;
  let dir: string;
  let marker: string;
  let groups: ComputeCgroupManager;
  let driver: DockerWorkloadDriver;
  const restart = () =>
    new DockerWorkloadDriver(groups, () => [root], undefined, new DockerImagePreparer(root));

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'servix-restart-'));
    dir = join(root, 'workspaces', 'alloc-' + id);
    marker = join(root, 'docker-allocations', id);
    groups = new ComputeCgroupManager({ systemdSliceName: 'servix-restart-test.slice' });
    vi.spyOn(groups, 'killAndRemoveAllocation').mockResolvedValue({
      killed: true,
      remainingPids: 0,
    });
    vi.spyOn(groups, 'listManagedAllocations').mockResolvedValue([]);
    vi.mocked(docker.dockerCommand).mockResolvedValue({
      code: 0,
      out: digest + '|[]|4096',
      err: '',
    });
    vi.mocked(docker.dockerCommandOk).mockResolvedValueOnce('systemd 2').mockResolvedValue('');
    vi.mocked(docker.removeContainer).mockResolvedValue(true);
    vi.mocked(docker.inspectContainer).mockResolvedValue(null);
    vi.mocked(docker.discoverContainers).mockResolvedValue([]);
    driver = restart();
    await driver.prepare(spec);
  });

  afterEach(async () => {
    busy.clear();
    extraMounts.clear();
    if (driver.activeCount()) await driver.terminate(id);
    mounts.clear();
    vi.restoreAllMocks();
    vi.resetAllMocks();
    await rm(root, { recursive: true, force: true });
  });

  async function expectClean() {
    expect(mounts.size).toBe(0);
    expect(await pathAbsent(dir)).toBe(true);
    expect(await readdir(join(root, 'docker-allocations'))).toEqual([]);
  }

  it('recovers an env file left between staging and Docker create acknowledgement', async () => {
    await writeFile(marker + '.env', 'TEST_KEY=example\n', { mode: 0o600 });
    mounts.set(join(dir, 'outputs'), 'servix-' + id);
    expect(await restart().reconcile([root])).toContainEqual(
      expect.objectContaining({ allocationId: id, ok: true }),
    );
    await expectClean();
  });

  it('retains the marker on failed unmount and recovers with a fresh driver', async () => {
    for (const sub of ['outputs', 'tmp']) mounts.set(join(dir, sub), 'servix-' + id);
    busy.add(join(dir, 'tmp'));
    expect(await restart().terminate(id)).toMatchObject({ ok: false });
    expect(await pathAbsent(marker)).toBe(false);
    expect(await pathAbsent(dir)).toBe(false);
    busy.clear();
    expect(await restart().terminate(id)).toMatchObject({ ok: true, workspaceRemoved: true });
    await expectClean();
  });

  it('refuses stacked mounts even if the first mount belongs to the allocation', async () => {
    const tmp = join(dir, 'tmp');
    mounts.set(tmp, 'servix-' + id);
    extraMounts.add(`3 2 0:3 / ${tmp} rw - tmpfs unrelated rw`);
    expect(await restart().terminate(id)).toMatchObject({ ok: false });
    expect(mounts.has(tmp)).toBe(true);
    expect(await pathAbsent(marker)).toBe(false);
  });

  it('quarantines a truncated marker without blocking cleanup of other allocations', async () => {
    const broken = join(root, 'docker-allocations', 'broken');
    await writeFile(broken, '{"id":');
    const recovery = await restart().reconcile([root]);
    expect(recovery).toContainEqual(expect.objectContaining({ allocationId: 'broken', ok: false }));
    expect(recovery).toContainEqual(expect.objectContaining({ allocationId: id, ok: true }));
    expect(await pathAbsent(broken)).toBe(false);
    expect(await pathAbsent(dir)).toBe(true);
  });

  it('reconstructs an exact legacy cgroup path after an interrupted renewal', async () => {
    const parent = '/sys/fs/cgroup/servix.slice/' + groups.systemdSliceName + '/docker-' + containerId + '.scope';
    await writeFile(marker, JSON.stringify({ id: containerId, parent }));
    await writeFile(marker + '.next', '{"id":');
    expect(await restart().reconcile([root])).toContainEqual(expect.objectContaining({ allocationId: id, ok: true }));
    expect(groups.killAndRemoveAllocation).toHaveBeenCalledWith(expect.objectContaining({ cgroupPath: parent }));
    await expectClean();
  });

  it('never unmounts another allocation while cleaning an unregistered workspace', async () => {
    mounts.set(join(dir, 'tmp'), 'servix-unrelated');
    expect(await restart().terminate(id)).toMatchObject({ ok: false });
    expect(mounts.get(join(dir, 'tmp'))).toBe('servix-unrelated');
    expect(await pathAbsent(marker)).toBe(false);
  });

  it('retries incomplete cleanup after create acknowledgement and Docker inspection both fail', async () => {
    vi.mocked(docker.dockerCommandOk).mockRejectedValueOnce(new Error('Docker create interrupted'));
    vi.mocked(docker.inspectContainer).mockRejectedValueOnce(new Error('agent timeout'));
    await expect(driver.start(id)).rejects.toThrow('Docker create interrupted');
    expect(driver.activeCount()).toBe(1);
    expect(mounts.size).toBe(2);
    expect(await pathAbsent(marker)).toBe(false);
    expect(await pathAbsent(marker + '.env')).toBe(true);
    expect(await driver.reconcile([root])).toContainEqual(
      expect.objectContaining({ allocationId: id, ok: true }),
    );
    expect(driver.activeCount()).toBe(0);
    await expectClean();
  });

  async function startMockContainer(network = 'none') {
    const info: docker.ContainerInspection = {
      Id: containerId,
      State: { Status: 'created', Running: false, Pid: 0, ExitCode: 0 },
      Config: { User: '65534:65534', Labels: { 'servix.compute.allocation': id }, Env: [] },
      HostConfig: {
        CgroupParent: groups.systemdSliceName,
        NanoCpus: 200_000_000,
        Memory: spec.memoryBytes,
        MemorySwap: spec.memoryBytes,
        PidsLimit: 12,
        NetworkMode: network,
        ReadonlyRootfs: true,
        Privileged: false,
        CapDrop: ['ALL'],
        SecurityOpt: ['no-new-privileges'],
        Tmpfs: { '/tmp': 'size=4096' },
      },
      Mounts: ['inputs', 'outputs', 'tmp'].map((sub) => ({
        Type: 'bind',
        Source: join(dir, sub),
        Destination: '/workspace/' + sub,
        RW: sub !== 'inputs',
      })),
    };
    vi.mocked(docker.inspectContainer)
      .mockResolvedValueOnce(info)
      .mockResolvedValueOnce({
        ...info,
        State: { ...info.State, Status: 'running', Running: true },
      });
    await expect(driver.start(id)).resolves.toMatchObject({ state: 'running' });
  }

  it('renews the same running service beyond an hour, then reclaims it when renewals stop', async () => {
    expect(await driver.terminate(id)).toMatchObject({ ok: true });
    driver = restart();
    await driver.prepare({ ...spec, servicePort: 8080, bindHostPort: 18080, maxDurationSec: 3600,
      leaseExpiresAt: Date.now() + 600000 });
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    try {
      await startMockContainer('bridge');
      for (let seq = 2; seq <= 10; seq++) {
        await vi.advanceTimersByTimeAsync(480000);
        const end = Date.now() + 600000;
        expect(await driver.renewLease(id, end, seq)).toMatchObject({ allocationId: id, leaseExpiresAt: end });
        await expect(driver.renewLease(id, end, seq - 1)).rejects.toThrow('Stale lease');
        expect(driver.activeCount()).toBe(1);
      }
      await vi.advanceTimersByTimeAsync(600001);
      // Queue behind the independent expiry callback, without initiating another stop.
      await expect(driver.renewLease(id, Date.now() + 600000, 11)).rejects.toThrow();
      expect(driver.activeCount()).toBe(0);
      await expectClean();
    } finally {
      vi.useRealTimers();
    }
  });

  it('can recover the container cgroup from a marker after lease renewal', async () => {
    await startMockContainer();
    await driver.renewLease(id, Date.now() + 60_000, 2);
    // Docker has since lost the container. Its cgroup path must still be reconstructed.
    expect(await restart().reconcile([root])).toContainEqual(
      expect.objectContaining({ allocationId: id, ok: true }),
    );
    expect(groups.killAndRemoveAllocation).toHaveBeenCalledWith({
      cgroupPath: join(
        '/sys/fs/cgroup/servix.slice',
        groups.systemdSliceName,
        'docker-' + containerId + '.scope',
      ),
    });
    await expectClean();
  });
});
