// Author: RAUSHAN KUMAR CHAUDHARY
import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, mkdtemp, readFile, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ComputeCgroupManager } from '../src/compute/cgroups/cgroup-manager.js';
import { collectOutputManifest, stageArtifacts } from '../src/compute/isolation/artifacts.js';
import { DockerImagePreparer } from '../src/compute/runtime/image-preparer.js';
import { DockerWorkloadDriver } from '../src/compute/runtime/docker-driver.js';

const exec = promisify(execFile);
const digest = 'sha256:' + 'a'.repeat(64);
const sha256 = (value: Buffer | string) => createHash('sha256').update(value).digest('hex');

// Only select an already cached image. Docker may be absent in a unit-test environment.
const localImages = await exec('docker', [
  'image', 'ls', '--digests', '--filter', 'reference=alpine', '--format', '{{.Repository}}@{{.Digest}}',
], { timeout: 10_000 }).then(r => r.stdout.trim().split('\n'), () => []);
const localAlpine = localImages.find(image => /^alpine@sha256:[a-f0-9]{64}$/.test(image));

function spec() {
  return {
    allocationId: randomUUID(),
    image: localAlpine ?? 'alpine@' + digest,
    cpuMillicores: 250,
    memoryBytes: 64 * 1024 ** 2,
    pidsLimit: 12,
    maxStorageBytes: 2 * 1024 ** 2,
    maxLogBytes: 4096,
    maxDurationSec: 45,
    networkAccess: 'none' as const,
  };
}

function artifact(relativePath: string, data: Buffer | string) {
  return { relativePath, sha256: sha256(data), dataBase64: Buffer.from(data).toString('base64') };
}

describe('general-purpose Docker workloads', () => {
  let root: string;
  let driver: DockerWorkloadDriver;
  let allocation: ReturnType<typeof spec>;
  let prepared: boolean;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'servix-runtime-'));
    allocation = spec();
    prepared = false;
    driver = new DockerWorkloadDriver(new ComputeCgroupManager({
      systemdSliceName: `servix-runtimetest${process.pid}.slice`,
      cgroupfsBaseDir: `/sys/fs/cgroup/servix-runtimetest${process.pid}`,
    }), () => [root], () => true, new DockerImagePreparer(root));
  });
  afterEach(async () => {
    try {
      if (prepared || driver.listActive().some(handle => handle.allocationId === allocation.allocationId)) {
        expect(await driver.terminate(allocation.allocationId)).toMatchObject({ ok: true });
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }, 60_000);

  it.each([
    { image: 'alpine:latest' },
    { image: 'alpine', imageDigest: 'sha256:bad' },
    { privileged: true },
    { mounts: ['/var/run/docker.sock:/var/run/docker.sock'] },
    { binds: ['/run/docker.sock:/run/docker.sock'] },
    { mounts: ['/tmp:/workspace'] },
    { networkAccess: 'host' },
    { user: '0:0' },
    { capAdd: ['ALL'] },
    { readOnly: false },
    { cpuMillicores: -1 },
    { memoryBytes: Number.MAX_SAFE_INTEGER },
    { maxStorageBytes: -1 },
    { pidsLimit: 0 },
    { maxDurationSec: Infinity },
    { maxLogBytes: Number.MAX_SAFE_INTEGER },
    { allocationId: '../other-allocation' },
  ])('rejects unsafe workload overrides %o', async extra => {
    await expect(async () => driver.validate({ ...allocation, ...extra })).rejects.toThrow();
  });

  it('accepts an image and separate verified digest', async () => {
    await driver.validate({ ...allocation, image: 'alpine', imageDigest: digest });
  });

  it.each(['../file', 'safe/../../file', '/tmp/file', 'nul\x00file'])('rejects invalid artifact path %j', async path => {
    await expect(driver.prepare({ ...allocation, inputs: [artifact(path, 'input')] })).rejects.toThrow();
  });

  it('rejects mismatched content digest and total input size over the storage limit', async () => {
    const input = artifact('input.txt', 'input');
    await expect(driver.prepare({ ...allocation, inputs: [{ ...input, sha256: sha256('wrong') }] })).rejects.toThrow();
    const data = Buffer.alloc(750_000, 65);
    await expect(driver.prepare({
      ...allocation, maxStorageBytes: 1024 ** 2, inputs: [artifact('one', data), artifact('two', data)],
    })).rejects.toThrow();
  });

  it('enforces the aggregate cache budget for inline input staging', async () => {
    await expect(stageArtifacts(root, join(root, 'inputs'), [artifact('x', '12345')], 128, 4))
      .rejects.toThrow(/storage ceiling/);
  });

  it('keeps staged inputs readable by the isolated user under a restrictive agent umask', async () => {
    const inputs = join(root, 'inputs');
    await mkdir(inputs, { mode: 0o700 });
    const mask = process.umask(0o077);
    try {
      await stageArtifacts(root, inputs, [artifact('dir/sub/runner.mjs', 'test')], 1024);
    } finally {
      process.umask(mask);
    }
    expect((await stat(join(inputs, 'dir/sub/runner.mjs'))).mode & 0o777).toBe(0o444);
    expect((await stat(join(inputs, 'dir'))).mode & 0o001).toBe(1);
    expect((await stat(inputs)).mode & 0o777).toBe(0o700);
  });

  it('refuses a damaged cached artifact even when its filename matches the requested hash', async () => {
    const sum = sha256('input');
    const cache = join(root, 'cache', 'sha256');
    await mkdir(cache, { recursive: true, mode: 0o700 });
    await writeFile(join(cache, sum), 'other');
    await expect(stageArtifacts(root, join(root, 'inputs'), [{ relativePath: 'example.txt', sha256: sum }], 500))
      .rejects.toThrow(/hash/i);
  });

  it('extracts regular archive entries within the target and verifies cached content when used again', async () => {
    const fixture = join(root, 'fixture');
    await mkdir(fixture);
    await writeFile(join(fixture, 'file.txt'), 'example');
    const { stdout } = await exec('tar', ['--format=ustar', '-C', fixture, '-cf', '-', 'file.txt'], { encoding: 'buffer' });
    const tar = { ...artifact('bundle', stdout), format: 'tar' as const };
    const limit = allocation.maxStorageBytes;
    await stageArtifacts(root, join(root, 'inputs'), [tar], limit);
    expect(await readFile(join(root, 'inputs', 'bundle', 'file.txt'), 'utf8')).toBe('example');
    await stageArtifacts(root, join(root, 'more-inputs'), [{ relativePath: 'archived.tar', sha256: tar.sha256 }], limit);
    expect(await readFile(join(root, 'more-inputs', 'archived.tar'))).toEqual(stdout);
  });

  it('refuses archive entries that would introduce a symlink', async () => {
    const fixture = join(root, 'fixture');
    await mkdir(fixture);
    await symlink('plain.txt', join(fixture, 'link'));
    const { stdout } = await exec('tar', ['--format=ustar', '-C', fixture, '-cf', '-', 'link'], { encoding: 'buffer' });
    await expect(stageArtifacts(root, join(root, 'inputs'), [
      { ...artifact('bundle', stdout), format: 'tar' },
    ], allocation.maxStorageBytes)).rejects.toThrow(/entry type/i);
  });

  it('rejects output entries exceeding the total manifest budget', async () => {
    const outputs = join(root, 'outputs');
    await mkdir(outputs);
    await writeFile(join(outputs, 'one'), '12345');
    await writeFile(join(outputs, 'two'), '6789');
    await expect(collectOutputManifest(outputs, 8)).rejects.toThrow();
  });

  it.skipIf(!localAlpine)('runs pinned offline with enforced limits, hashes outputs, bounds logs and verifies teardown', async () => {
    const input = artifact('nested/hello.txt', 'hello');
    const script = [
      'set -eu',
      'test "$(id -u):$(id -g)" = 65534:65534',
      'test "$(cat /sys/fs/cgroup/memory.max)" = 67108864',
      'test "$(cat /sys/fs/cgroup/memory.swap.max)" = 0',
      'test "$(cat /sys/fs/cgroup/pids.max)" = 12',
      'set -- $(cat /sys/fs/cgroup/cpu.max)',
      'test "$(( $1 * 1000 / $2 ))" = 250',
      'touch /tmp/ok /workspace/tmp/ok',
      '! touch /workspace/inputs/probe 2>/dev/null',
      'grep -Eq "^[^ ]+ /workspace/inputs [^ ]+ ro[, ]" /proc/mounts',
      'grep -Eq "^NoNewPrivs:[[:space:]]+1$" /proc/self/status',
      'grep -Eq "^CapEff:[[:space:]]+0+$" /proc/self/status',
      'grep -Eq "^[^ ]+ / [^ ]+ ro[, ]" /proc/mounts',
      'cp /workspace/inputs/nested/hello.txt /workspace/outputs/z.txt',
      'printf alpha > /workspace/outputs/a.txt',
      'head -c 8192 /dev/zero | tr "\\000" .',
      'printf runtime-complete',
    ].join('\n');
    await driver.prepare({ ...allocation, command: ['sh', '-c', script], inputs: [input] });

    prepared = true;
    const dir = join(root, 'workspaces', 'alloc-' + allocation.allocationId);
    for (const subdir of ['', 'inputs', 'tmp', 'outputs']) {
      const s = await stat(join(dir, subdir));
      expect(s.mode & 0o777).toBe(0o700);
      if (process.getuid?.() === 0) expect([s.uid, s.gid]).toEqual([65534, 65534]);
    }
    expect(await readFile(join(root, 'cache', 'sha256', input.sha256), 'utf8')).toBe('hello');

    await driver.start(allocation.allocationId);
    await expect.poll(async () => (await driver.getStatus(allocation.allocationId)).state, { timeout: 20_000 }).toBe('exited');
    const { logs } = await driver.readLogs(allocation.allocationId);
    expect(Buffer.byteLength(logs)).toBeLessThanOrEqual(allocation.maxLogBytes);
    expect(logs.length).toBeGreaterThan(0);
    expect((await driver.collectResults(allocation.allocationId)).files).toEqual([
      { relativePath: 'a.txt', sha256: sha256('alpha'), sizeBytes: 5 },
      { relativePath: 'z.txt', sha256: sha256('hello'), sizeBytes: 5 },
    ]);
    expect(await driver.terminate(allocation.allocationId)).toMatchObject({
      ok: true, allocationId: allocation.allocationId, terminated: true,
      remainingPids: 0, cgroupRemoved: true, workspaceRemoved: true, containerRemoved: true,
    });
    prepared = false;
    await expect(lstat(dir)).rejects.toMatchObject({ code: 'ENOENT' });
  }, 240_000);

  it.skipIf(!localAlpine)('rejects a workload-produced symlink during output collection', async () => {
    await driver.prepare({ ...allocation, command: ['ln', '-s', '/workspace/inputs', '/workspace/outputs/input-link'] });
    prepared = true;
    await driver.start(allocation.allocationId);
    await expect.poll(async () => (await driver.getStatus(allocation.allocationId)).state, { timeout: 20_000 }).toBe('exited');
    await expect(driver.collectResults(allocation.allocationId)).rejects.toThrow();
  }, 240_000);

  it.skipIf(!localAlpine)('reclaims a running workload at its local deadline', async () => {
    await driver.prepare({ ...allocation, maxDurationSec: 2, command: ['sleep', '60'] });
    prepared = true;
    await driver.start(allocation.allocationId);
    await expect.poll(() => driver.activeCount(), { timeout: 20_000 }).toBe(0);
    prepared = false;
    await expect(lstat(join(root, 'workspaces', 'alloc-' + allocation.allocationId)))
      .rejects.toMatchObject({ code: 'ENOENT' });
  }, 240_000);
});
