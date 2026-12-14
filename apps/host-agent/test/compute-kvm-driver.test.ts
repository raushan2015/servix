import { createHash, randomUUID } from 'node:crypto';
import { access, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KvmWorkloadDriver } from '../src/compute/runtime/kvm-driver.js';
import { libvirtStatus } from '../src/vm/virsh.js';

const sha256 = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');

const hasKvmHardware = await (async () => {
  try {
    await access('/dev/kvm');
    await access('/var/lib/libvirt/images/alpine-3.24.qcow2');
    const libvirt = await libvirtStatus();
    return Boolean(libvirt.available && process.getuid?.() === 0);
  } catch {
    return false;
  }
})();

describe('KvmWorkloadDriver disposable KVM/libvirt workloads', () => {
  const testRoot = join(tmpdir(), `servix-compute-kvm-test-${process.pid}`);
  let driver: KvmWorkloadDriver;

  beforeAll(async () => {
    await mkdir(testRoot, { recursive: true, mode: 0o755 });
    driver = new KvmWorkloadDriver(() => [testRoot], () => true);
  });

  afterAll(async () => {
    await driver?.terminateAll('shutdown').catch(() => undefined);
    await rm(testRoot, { recursive: true, force: true }).catch(() => undefined);
  });

  it('rejects malformed or out-of-bounds KVM workload options', () => {
    expect(() => driver.validate({ allocationId: '../escape' })).toThrow();
    expect(() =>
      driver.validate({
        allocationId: 'alloc-kvm-bad',
        cpuMillicores: 1000,
        memoryBytes: 256 * 1024 * 1024,
        maxStorageBytes: 32 * 1024 * 1024,
        privileged: true,
        command: ['/bin/sh', '-c', 'echo hi'],
      }),
    ).toThrow(/Unsupported KVM workload option/);
  });

  it.runIf(hasKvmHardware)(
    'boots a disposable KVM overlay VM, executes bounded workload with staged inputs, collects outputs via debugfs, and verifies cleanup',
    async () => {
      const allocationId = `kvm-${randomUUID().slice(0, 8)}`;
      const payload = Buffer.from('hello-servix-kvm\n');

      await driver.prepare({
        allocationId,
        runtime: 'kvm_libvirt',
        image: 'alpine-3.24',
        imageDigest: 'sha256:' + '0'.repeat(64),
        cpuMillicores: 1000,
        memoryBytes: 256 * 1024 * 1024,
        maxStorageBytes: 32 * 1024 * 1024,
        pidsLimit: 32,
        maxDurationSec: 45,
        networkAccess: 'none',
        inputs: [
          {
            relativePath: 'message.txt',
            sha256: sha256(payload),
            dataBase64: payload.toString('base64'),
          },
        ],
        command: [
          '/bin/sh',
          '-c',
          'tr a-z A-Z < "$INPUT_DIR/message.txt" > "$OUTPUT_DIR/upper.txt" && uname -a > "$OUTPUT_DIR/uname.txt" && echo kvm-ok',
        ],
        arguments: [],
      });

      const started = await driver.start(allocationId);
      expect(['running', 'exited']).toContain(started.state);

      const deadline = Date.now() + 45_000;
      let status = await driver.getStatus(allocationId);
      while (status.state === 'running' && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 500));
        status = await driver.getStatus(allocationId);
      }

      const logs = await driver.readLogs(allocationId, 100);
      expect(status.state).toBe('exited');
      expect(status.exitCode).toBe(0);
      expect(logs.logs).toContain('kvm-ok');

      const collected = await driver.collectResults(allocationId, { includeContent: true, maxBytes: 1024 * 1024 });
      const upper = collected.files.find((f) => f.relativePath === 'upper.txt');
      expect(upper).toBeTruthy();
      expect(Buffer.from(upper!.dataBase64!, 'base64').toString('utf8').trim()).toBe('HELLO-SERVIX-KVM');

      const cleanup = await driver.terminateExecution(allocationId, 'user');
      expect(cleanup.ok).toBe(true);
      expect(cleanup.terminated).toBe(true);
      expect(cleanup.workspaceRemoved).toBe(true);
      expect(cleanup.containerRemoved).toBe(true);
    },
    90_000,
  );
});
