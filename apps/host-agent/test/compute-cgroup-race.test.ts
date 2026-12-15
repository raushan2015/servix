// Author: RAUSHAN KUMAR CHAUDHARY
import { mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as capabilities from '../src/compute/capabilities/detect.js';
import { ComputeCgroupManager } from '../src/compute/cgroups/cgroup-manager.js';
import { removeIsolatedWorkspace } from '../src/compute/isolation/workspace.js';
import { DockerImagePreparer } from '../src/compute/runtime/image-preparer.js';
import { DockerWorkloadDriver } from '../src/compute/runtime/docker-driver.js';
import * as docker from '../src/compute/runtime/docker-inspect.js';

vi.mock('node:fs/promises', async (original) => {
  const fs = await original<typeof import('node:fs/promises')>();
  return { ...fs, readFile: vi.fn(fs.readFile), readdir: vi.fn(fs.readdir), stat: vi.fn(fs.stat) };
});
// Exercise start() without requiring Docker, real mounts, or a particular exit timing.
vi.mock('node:child_process', async (original) => ({
  ...(await original<typeof import('node:child_process')>()),
  execFile: (_cmd: string, _args: string[], done: (error: null) => void) => done(null),
}));
vi.mock('../src/compute/runtime/docker-inspect.js', async (original) => ({
  ...(await original<typeof import('../src/compute/runtime/docker-inspect.js')>()),
  dockerCommand: vi.fn(),
  dockerCommandOk: vi.fn(),
  inspectContainer: vi.fn(),
  removeContainer: vi.fn(),
}));

const id = 'short-task';
const containerId = 'a'.repeat(64);
const digest = 'sha256:' + 'b'.repeat(64);
const spec = {
  allocationId: id,
  image: 'alpine@' + digest,
  cpuMillicores: 200,
  memoryBytes: 32 * 1024 ** 2,
  pidsLimit: 12,
  maxStorageBytes: 8 * 1024 ** 2,
  maxLogBytes: 4096,
  maxDurationSec: 30,
};
const readError = (code: string) => Object.assign(new Error(code), { code, syscall: 'read' });

describe('cgroup teardown during Docker startup', () => {
  let root: string;
  let dir: string;
  let groups: ComputeCgroupManager;
  let driver: DockerWorkloadDriver;

  beforeEach(async () => {
    const actualFs = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises');
    vi.mocked(stat).mockImplementation(((p: Parameters<typeof actualFs.stat>[0]) =>
      p === '/proc/self/ns/mnt' || p === '/proc/1/ns/mnt'
        ? Promise.resolve({ dev: 1, ino: 1 } as Awaited<ReturnType<typeof actualFs.stat>>)
        : actualFs.stat(p)) as typeof actualFs.stat);
    root = await mkdtemp(join(tmpdir(), 'servix-race-'));
    dir = join(root, 'workspaces', 'alloc-' + id);
    groups = new ComputeCgroupManager({
      systemdSliceName: 'servix-racetest.slice',
      cgroupfsBaseDir: join(root, 'cgroups'),
    });
    vi.mocked(docker.dockerCommand).mockResolvedValue({ code: 0, out: `${digest}|["alpine@${digest}"]|1048576`, err: '' });
    driver = new DockerWorkloadDriver(groups, () => [root], undefined, new DockerImagePreparer(root));
    await driver.prepare(spec);
    vi.mocked(docker.dockerCommandOk)
      .mockResolvedValueOnce('systemd 2')
      .mockResolvedValueOnce(digest)
      .mockResolvedValue('');
    vi.mocked(docker.removeContainer).mockResolvedValue(true);
    vi.spyOn(groups, 'killAndRemoveAllocation').mockResolvedValue({
      killed: true,
      remainingPids: 0,
    });
  });

  afterEach(async () => {
    if (driver.activeCount()) await driver.terminate(id);
    vi.resetAllMocks();
    vi.restoreAllMocks();
    await rm(root, { recursive: true, force: true });
  });

  function inspection(status: string): docker.ContainerInspection {
    return {
      Id: containerId,
      State: { Status: status, Running: status === 'running', Pid: 0, ExitCode: 0 },
      Config: { User: '65534:65534', Labels: { 'servix.compute.allocation': id }, Env: [] },
      HostConfig: {
        CgroupParent: groups.systemdSliceName,
        NanoCpus: 200_000_000,
        Memory: spec.memoryBytes,
        MemorySwap: spec.memoryBytes,
        PidsLimit: 12,
        NetworkMode: 'none',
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
  }

  function startup(status: string | null, code: string, vanish = false) {
    vi.mocked(docker.inspectContainer)
      .mockResolvedValueOnce(inspection('created'))
      .mockResolvedValueOnce(status ? inspection(status) : null)
      .mockResolvedValue(vanish || !status ? null : inspection(status));
    vi.mocked(readFile)
      .mockRejectedValueOnce(readError(code))
      .mockResolvedValueOnce(String(spec.memoryBytes))
      .mockResolvedValueOnce('0')
      .mockResolvedValueOnce('12');
    return driver.start(id);
  }

  it.each(['ENODEV', 'ENOENT'])('accepts %s only after confirming exit', async (code) => {
    await expect(startup('exited', code)).resolves.toMatchObject({ state: 'exited', exitCode: 0 });
    expect(readFile).toHaveBeenCalledWith(expect.stringMatching(/cpu[.]max$/), 'utf8');
    expect(docker.inspectContainer).toHaveBeenNthCalledWith(2, containerId, id);
    await expect(driver.terminate(id)).resolves.toMatchObject({ ok: true });
  });

  it('waits for the Engine to publish exit after the kernel has removed the cgroup', async () => {
    const result = startup('running', 'ENOENT');
    vi.mocked(docker.inspectContainer).mockResolvedValue(inspection('exited'));
    await expect(result).resolves.toMatchObject({ state: 'exited', exitCode: 0 });
    expect(docker.inspectContainer).toHaveBeenNthCalledWith(3, containerId, id);
  });

  it.each(['running', null])('fails closed on ENODEV with status %s', async (status) => {
    await expect(startup(status, 'ENODEV')).rejects.toThrow();
    expect(docker.removeContainer).toHaveBeenCalledWith(containerId, id);
    expect(driver.activeCount()).toBe(0);
  });

  it('does not excuse unrelated read errors after exit', async () => {
    await expect(startup('exited', 'EACCES')).rejects.toMatchObject({ code: 'EACCES' });
    expect(driver.activeCount()).toBe(0);
  });

  it('cleans up if the container disappears during the final startup inspection', async () => {
    await expect(startup('exited', 'ENODEV', true)).rejects.toThrow('Managed container missing');
    expect(driver.activeCount()).toBe(0);
  });

  it('skips a vanished cgroup parent but never reports an unreadable one as empty', async () => {
    vi.spyOn(capabilities, 'detectComputeCapabilities').mockResolvedValue({
      cgroupsVersion: 'v2',
      cgroupHierarchy: 'cgroupfs_v2',
    } as Awaited<ReturnType<typeof capabilities.detectComputeCapabilities>>);
    vi.mocked(readdir).mockRejectedValueOnce(readError('ENODEV'));
    await expect(groups.listManagedAllocations()).resolves.toEqual([]);
    const existing = new ComputeCgroupManager({ cgroupfsBaseDir: root });
    vi.mocked(readdir).mockRejectedValueOnce(readError('ENODEV'));
    await expect(existing.listManagedAllocations()).rejects.toThrow(
      'Cannot verify managed cgroup inventory',
    );
  });

  it('keeps missing statistics nullable when a cgroup vanishes during sampling', async () => {
    vi.mocked(readFile).mockRejectedValue(readError('ENODEV'));
    await expect(groups.readStats('/vanished')).resolves.toMatchObject({
      cpuUsageUsec: null,
      memoryCurrentBytes: null,
      memoryPeakBytes: null,
      pidsCurrent: null,
      ioReadBytes: null,
      ioWriteBytes: null,
    });
    vi.mocked(readFile).mockReset();
  });

  it('keeps the workspace for reconciliation if mount information is unavailable', async () => {
    vi.mocked(readFile).mockRejectedValueOnce(readError('ENODEV'));
    await expect(removeIsolatedWorkspace(dir)).resolves.toBe(false);
    await expect(removeIsolatedWorkspace(dir)).resolves.toBe(true);
  });
});
