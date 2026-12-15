// Author: RAUSHAN KUMAR CHAUDHARY
import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { access, chmod, chown, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { promisify } from 'node:util';
import { libvirtStatus, virsh } from '../../vm/virsh.js';
import type { OutputArtifact } from '../isolation/artifacts.js';
import { stageArtifacts } from '../isolation/artifacts.js';
import {
  allocationKey,
  assertManagedDirectory,
  createIsolatedWorkspace,
  isSafeStorageRoot,
  pathAbsent,
  removeIsolatedWorkspace,
  secureDirectory,
} from '../isolation/workspace.js';
import type { ComputeRuntimeDriver, WorkloadSpec } from './driver.js';
import { unverified, WorkloadLaunchFence, type CleanupVerificationResult, type WorkloadStopReason } from './registry.js';

const exec = promisify(execFile);
const exists = (p: string) => access(p).then(() => true, () => false);
const allowedKvmKeys = new Set([
  'allocationId',
  'reservationId',
  'leaseExpiresAt',
  'leaseSeq',
  'expectedConfigRevision',
  'runtime',
  'image',
  'imageDigest',
  'networkAccess',
  'selfOrigin',
  'command',
  'arguments',
  'env',
  'inputs',
  'cpuMillicores',
  'memoryBytes',
  'maxStorageBytes',
  'diskReadBps',
  'diskWriteBps',
  'pidsLimit',
  'maxDurationSec',
  'maxLogBytes',
]);

const DEFAULT_BASE_IMAGES = [
  process.env.SERVIX_KVM_BASE_IMAGE ?? '/var/lib/libvirt/images/alpine-3.24.qcow2',
  '/var/lib/libvirt/images/alpine-3.24.qcow2',
];

interface KvmJob {
  id: string;
  domainName: string;
  reservationId: string;
  leaseExpiresAt: number;
  hardDeadlineAt: number;
  leaseSeq: number;
  root: string;
  dir: string;
  vmDir: string;
  marker: string;
  spec?: WorkloadSpec;
  state: 'preparing' | 'prepared' | 'starting' | 'running' | 'reconciling';
  timer?: NodeJS.Timeout;
  leaseTimer?: NodeJS.Timeout;
  stopping: boolean;
}

const domainNameFor = (id: string) => `servix-kvm-${id.replace(/[^a-zA-Z0-9-]/g, '').slice(0, 48)}`;
const markerDir = (root: string) => join(root, 'kvm-allocations');
const workspace = (root: string, id: string) => join(root, 'workspaces', 'alloc-' + id);
const kvmWorkRoot = '/var/lib/libvirt/servix-kvm-work';
const kvmCacheRoot = '/var/lib/libvirt/servix-kvm-cache';

function shellQuote(s: string): string {
  return `'${s.replace(/'/g, `'\\''`)}'`;
}

export class KvmWorkloadDriver implements ComputeRuntimeDriver {
  readonly runtimeKind = 'kvm_libvirt';
  private readonly launchFence = new WorkloadLaunchFence();
  private readonly jobs = new Map<string, KvmJob>();
  private readonly operations = new Map<string, Promise<unknown>>();
  private readonly proofs = new Map<string, CleanupVerificationResult>();

  constructor(
    private readonly approvedRoots: () => string[],
    private readonly mayStart: (spec: WorkloadSpec) => boolean = () => true,
    private readonly maxArtifactCacheBytes: () => number = () => 2 * 1024 ** 3,
  ) {}

  fence(ids: string[]) {
    this.launchFence.add(ids);
  }
  activeCount() {
    return this.jobs.size;
  }
  listActive() {
    return [...this.jobs.entries()].map(([allocationId, job]) => ({ allocationId, selfOrigin: job.spec?.selfOrigin }));
  }

  validate(input: unknown): WorkloadSpec {
    if (!input || typeof input !== 'object' || Object.keys(input).some((k) => !allowedKvmKeys.has(k))) {
      throw new Error('Unsupported KVM workload option');
    }
    const spec = input as WorkloadSpec;
    allocationKey(spec.allocationId);
    if (!Number.isSafeInteger(spec.cpuMillicores) || spec.cpuMillicores < 100 || spec.cpuMillicores > 32000) {
      throw new Error('Invalid KVM cpuMillicores');
    }
    if (!Number.isSafeInteger(spec.memoryBytes) || spec.memoryBytes < 64 * 1024 * 1024 || spec.memoryBytes > 64 * 1024 ** 3) {
      throw new Error('Invalid KVM memoryBytes');
    }
    if (!DEFAULT_BASE_IMAGES.some((file) => basename(file, '.qcow2') === spec.image) ||
        !/^sha256:[0-9a-f]{64}$/.test(spec.imageDigest ?? '')) {
      throw new Error('KVM requires an approved base image and its SHA-256 digest');
    }
    if (!Number.isSafeInteger(spec.maxDurationSec) || spec.maxDurationSec < 1 || spec.maxDurationSec > 86400) {
      throw new Error('Invalid KVM duration');
    }
    if (!Number.isSafeInteger(spec.maxStorageBytes) || spec.maxStorageBytes < 16 * 1024 ** 2 || spec.maxStorageBytes > 512 * 1024 ** 2) {
      throw new Error('KVM workdisk must be between 16 and 512 MiB');
    }
    if (!spec.command || !Array.isArray(spec.command) || spec.command.length === 0) {
      throw new Error('KVM workload requires an explicit bounded command');
    }
    return spec;
  }

  private locked<T>(id: string, fn: () => Promise<T>): Promise<T> {
    const previous = this.operations.get(id) ?? Promise.resolve();
    const current = previous.catch(() => undefined).then(fn);
    this.operations.set(id, current);
    return current.finally(() => {
      if (this.operations.get(id) === current) this.operations.delete(id);
    });
  }

  private job(id: string): KvmJob {
    const j = this.jobs.get(allocationKey(id));
    if (!j) throw new Error('Unknown KVM workload allocation');
    return j;
  }

  private async resolveBaseGuestImage(root: string, spec: WorkloadSpec): Promise<string> {
    let basePath: string | null = null;
    for (const cand of DEFAULT_BASE_IMAGES) {
      if (cand && basename(cand, '.qcow2') === spec.image && (await exists(cand))) {
        basePath = cand;
        break;
      }
    }
    if (!basePath) throw new Error('No approved KVM base guest image found under /var/lib/libvirt/images');

    const hash = createHash('sha256');
    for await (const chunk of createReadStream(basePath)) hash.update(chunk);
    const digest = hash.digest('hex');
    if (spec.imageDigest !== `sha256:${digest}`) throw new Error('KVM base image digest mismatch');
    const cacheDir = (await exists('/var/lib/libvirt')) ? kvmCacheRoot : join(root, 'kvm-cache');
    await secureDirectory(cacheDir, 0o755);
    await chmod(cacheDir, 0o755);
    const workerTemplate = join(cacheDir, `servix-alpine-worker-${digest}.qcow2`);
    if (await exists(workerTemplate)) return workerTemplate;

    const tmpTemplate = `${workerTemplate}.tmp-${randomUUID()}`;
    const buildDir = await mkdtemp(join(cacheDir, 'build-'));
    try {
      await exec('qemu-img', ['create', '-f', 'qcow2', '-F', 'qcow2', '-b', basePath, tmpTemplate]);
    const bootScript = `#!/bin/sh
for _w in $(seq 1 100); do
  [ -b /dev/vdb ] || [ -b /dev/sdb ] && break
  sleep 0.1
done
mkdir -p /mnt/work
if mount -t ext4 /dev/vdb /mnt/work 2>/dev/null || mount -t ext4 /dev/sdb /mnt/work 2>/dev/null; then
  mkdir -p /mnt/work/outputs /mnt/work/tmp
  if [ -f /mnt/work/run.sh ]; then
    sh /mnt/work/run.sh > /mnt/work/outputs/.servix-stdout.log 2>&1
    RC=$?
  else
    RC=127
  fi
  printf '{"exitCode":%s}\\n' "$RC" > /mnt/work/outputs/.servix-status.json
  sync
  umount /mnt/work 2>/dev/null || true
fi
sync
poweroff -f
`;
      const scriptFile = join(buildDir, 'servix-kvm-exec.sh');
      await writeFile(scriptFile, bootScript, { mode: 0o755 });
      // Configure one-shot non-interactive execution inside the worker template
      await exec('virt-copy-in', ['-a', tmpTemplate, scriptFile, '/usr/local/bin/']);
      await exec('guestfish', ['--rw', '-a', tmpTemplate, '-i', 'sh', 'mv /usr/local/bin/servix-kvm-exec.sh /usr/local/bin/servix-kvm-exec && chmod 0755 /usr/local/bin/servix-kvm-exec && printf "\\n::once:/usr/local/bin/servix-kvm-exec\\n" >> /etc/inittab']);
      await rm(scriptFile, { force: true }).catch(() => undefined);
      await chmod(tmpTemplate, 0o644);
      await exec('mv', [tmpTemplate, workerTemplate]);
      return workerTemplate;
    } finally {
      await rm(buildDir, { recursive: true, force: true });
      await rm(tmpTemplate, { force: true });
    }
  }

  async prepare(input: unknown) {
    const spec = this.validate(input);
    const id = spec.allocationId;
    const root = this.approvedRoots().find(isSafeStorageRoot);
    if (!root || this.launchFence.has(id) || this.jobs.has(id) || this.proofs.has(id) || !this.mayStart(spec)) {
      throw new Error('KVM allocation unavailable');
    }
    if (!(await exists('/dev/kvm'))) throw new Error('/dev/kvm unavailable on host');
    const libvirt = await libvirtStatus();
    if (!libvirt.available) throw new Error(libvirt.reason ?? 'libvirt unavailable');

    const now = Date.now();
    if (spec.leaseExpiresAt != null && (!Number.isSafeInteger(spec.leaseExpiresAt) || spec.leaseExpiresAt <= now)) {
      throw new Error('KVM lease has expired');
    }
    const hardDeadlineAt = now + (spec.maxDurationSec + 30) * 1000;
    const leaseExpiresAt =
      typeof spec.leaseExpiresAt === 'number' && spec.leaseExpiresAt > now ? spec.leaseExpiresAt : hardDeadlineAt + 30_000;
    const domainName = domainNameFor(id);
    const vmDir = (await exists('/var/lib/libvirt')) ? join(kvmWorkRoot, `alloc-${id}`) : workspace(root, id);
    const job: KvmJob = {
      id,
      domainName,
      reservationId: spec.reservationId ?? id,
      leaseExpiresAt,
      hardDeadlineAt,
      leaseSeq: typeof spec.leaseSeq === 'number' ? spec.leaseSeq : 1,
      root,
      dir: workspace(root, id),
      vmDir,
      marker: join(markerDir(root), id),
      spec,
      state: 'preparing',
      stopping: false,
    };
    this.jobs.set(id, job);

    return this.locked(id, async () => {
      let markerOwned = false;
      let dirOwned = false;
      try {
        await secureDirectory(root, 0o755);
        await assertManagedDirectory(root);
        await secureDirectory(markerDir(root));
        await assertManagedDirectory(markerDir(root));
        if (!(await pathAbsent(job.dir))) throw new Error('KVM workspace already exists');

        await writeFile(
          job.marker,
          JSON.stringify({
            runtime: 'kvm_libvirt',
            domainName,
            reservationId: job.reservationId,
            leaseExpiresAt: job.leaseExpiresAt,
            hardDeadlineAt: job.hardDeadlineAt,
            leaseSeq: job.leaseSeq,
          }),
          { flag: 'wx', mode: 0o600 },
        );
        markerOwned = true;
        await createIsolatedWorkspace({ allocationId: id, approvedPaths: [root] });
        dirOwned = true;
        if (job.vmDir !== job.dir) {
          await secureDirectory(kvmWorkRoot, 0o755);
          await chmod(kvmWorkRoot, 0o755);
          await mkdir(job.vmDir, { mode: 0o755, recursive: true });
          await chmod(job.vmDir, 0o755);
        } else {
          if (process.getuid?.() === 0) await chown(job.dir, 0, 0);
          await chmod(job.dir, 0o755);
        }

        const diskStage = join(job.dir, 'diskstage');
        const stageInputs = join(diskStage, 'inputs');
        const stageOutputs = join(diskStage, 'outputs');
        const stageTmp = join(diskStage, 'tmp');
        await Promise.all([
          mkdir(stageInputs, { recursive: true, mode: 0o755 }),
          mkdir(stageOutputs, { recursive: true, mode: 0o755 }),
          mkdir(stageTmp, { recursive: true, mode: 0o755 }),
        ]);

        const stagedBytes = await stageArtifacts(root, stageInputs, spec.inputs ?? [], spec.maxStorageBytes, this.maxArtifactCacheBytes());
        const envExports = Object.entries(spec.env ?? {})
          .map(([k, v]) => `export ${k}=${shellQuote(v)}`)
          .join('\n');
        const cmdLine = [...(spec.command ?? []), ...(spec.arguments ?? [])].map(shellQuote).join(' ');
        const runSh = `#!/bin/sh
export INPUT_DIR=/mnt/work/inputs
export OUTPUT_DIR=/mnt/work/outputs
export TMPDIR=/mnt/work/tmp
${envExports}
cd /mnt/work
${cmdLine}
`;
        await writeFile(join(diskStage, 'run.sh'), runSh, { mode: 0o755 });

        const diskBytes = spec.maxStorageBytes;
        if (stagedBytes >= diskBytes - 2 * 1024 * 1024) throw new Error('Insufficient KVM workdisk capacity');
        const workDisk = join(job.vmDir, 'workdisk.ext4');
        await exec('truncate', ['-s', String(diskBytes), workDisk]);
        await exec('mkfs.ext4', ['-q', '-F', '-d', diskStage, workDisk]);

        const templateImg = await this.resolveBaseGuestImage(root, spec);
        const guestDisk = join(job.vmDir, 'root.qcow2');
        await exec('qemu-img', ['create', '-f', 'qcow2', '-F', 'qcow2', '-b', templateImg, guestDisk]);

        const vcpus = Math.max(1, Math.ceil(spec.cpuMillicores / 1000));
        const quotaUs = Math.max(10_000, Math.round(spec.cpuMillicores * 100));
        const memKiB = Math.max(65536, Math.round(spec.memoryBytes / 1024));
        const consoleLog = join(job.vmDir, 'console.log');
        await writeFile(consoleLog, '', { mode: 0o660 });
        if (process.getuid?.() === 0) {
          await chmod(guestDisk, 0o660);
          await chmod(workDisk, 0o660);
          // Allow libvirt-qemu (uid 64055) or qemu running under libvirtd to access overlay disks while host agent retains ownership of job.dir
          await chown(guestDisk, 64055, 64055);
          await chown(workDisk, 64055, 64055);
          await chown(consoleLog, 64055, 64055);
        }

        const domainXml = `<domain type='kvm'>
  <name>${domainName}</name>
  <memory unit='KiB'>${memKiB}</memory>
  <currentMemory unit='KiB'>${memKiB}</currentMemory>
  <vcpu placement='static'>${vcpus}</vcpu>
  <cputune>
    <global_period>100000</global_period>
    <global_quota>${quotaUs}</global_quota>
  </cputune>
  <os>
    <type arch='x86_64' machine='pc'>hvm</type>
    <boot dev='hd'/>
  </os>
  <features><acpi/><apic/></features>
  <cpu mode='host-passthrough'/>
  <on_poweroff>destroy</on_poweroff>
  <on_reboot>destroy</on_reboot>
  <on_crash>destroy</on_crash>
  <devices>
    <disk type='file' device='disk'>
      <driver name='qemu' type='qcow2'/>
      <source file='${guestDisk}'/>
      <target dev='vda' bus='virtio'/>
    </disk>
    <disk type='file' device='disk'>
      <driver name='qemu' type='raw'/>
      <source file='${workDisk}'/>
      <target dev='vdb' bus='virtio'/>
    </disk>
    <serial type='file'>
      <source path='${consoleLog}'/>
      <target port='0'/>
    </serial>
    <console type='file'>
      <source path='${consoleLog}'/>
      <target type='serial' port='0'/>
    </console>
    <memballoon model='none'/>
  </devices>
</domain>`;
        await writeFile(join(job.dir, 'domain.xml'), domainXml, { mode: 0o600 });

        job.state = 'prepared';
        return { allocationId: id, state: job.state };
      } catch (err) {
        job.state = 'reconciling';
        if (job.vmDir !== job.dir) await rm(job.vmDir, { recursive: true, force: true }).catch(() => undefined);
        if (dirOwned) await removeIsolatedWorkspace(job.dir).catch(() => undefined);
        if (markerOwned) await rm(job.marker, { force: true }).catch(() => undefined);
        this.jobs.delete(id);
        throw err;
      }
    });
  }

  async start(id: string) {
    return this.locked(allocationKey(id), async () => {
      const job = this.job(id);
      if (job.state !== 'prepared' || !job.spec || job.stopping || !this.mayStart(job.spec)) {
        throw new Error('KVM workload admission denied or not prepared');
      }
      if (Date.now() >= job.leaseExpiresAt) throw new Error('Reservation lease expired before VM start');

      job.state = 'starting';
      await virsh(['define', join(job.dir, 'domain.xml')]);
      await virsh(['start', job.domainName]);
      job.state = 'running';

      job.timer = setTimeout(() => {
        void this.terminateExecution(id, 'timeout');
      }, job.spec.maxDurationSec * 1000);
      job.timer.unref();
      job.leaseTimer = setTimeout(() => {
        void this.terminateExecution(id, 'timeout');
      }, Math.max(100, job.leaseExpiresAt - Date.now()));
      job.leaseTimer.unref();

      return this.getStatus(id);
    });
  }

  async getStatus(id: string) {
    const job = this.job(id);
    if (job.state !== 'running') return { allocationId: id, state: job.state };
    const domState = (await virsh(['domstate', job.domainName])).trim().toLowerCase();
    if (domState.includes('paused')) return { allocationId: id, state: 'reconciling' };
    if (domState.includes('running')) {
      return { allocationId: id, state: 'running' };
    }
    const status = await this.readExitStatus(job);
    return { allocationId: id, state: 'exited', exitCode: status };
  }

  private async readExitStatus(job: KvmJob): Promise<number> {
    const workDisk = join(job.vmDir, 'workdisk.ext4');
    try {
      const { stdout } = await exec('debugfs', ['-R', 'cat /outputs/.servix-status.json', workDisk], { timeout: 5_000 });
      const parsed = JSON.parse(stdout) as { exitCode?: number };
      return Number.isInteger(parsed.exitCode) ? parsed.exitCode! : 1;
    } catch {
      return 1;
    }
  }

  async readLogs(id: string, tail = 200) {
    const job = this.job(id);
    const workDisk = join(job.vmDir, 'workdisk.ext4');
    let stdoutLog = '';
    try {
      const res = await exec('debugfs', ['-R', 'cat /outputs/.servix-stdout.log', workDisk], { timeout: 5_000 });
      stdoutLog = res.stdout;
    } catch {
      stdoutLog = await readFile(join(job.vmDir, 'console.log'), 'utf8').catch(() => '');
    }
    const lines = stdoutLog.split('\n');
    return { logs: lines.slice(-tail).join('\n').slice(-(job.spec?.maxLogBytes ?? 65536)) };
  }

  async collectResults(id: string, opts?: { includeContent?: boolean; maxBytes?: number }): Promise<{ files: OutputArtifact[] }> {
    return this.locked(allocationKey(id), async () => {
      const job = this.job(id);
      const workDisk = join(job.vmDir, 'workdisk.ext4');
      const tmpOut = await mkdtemp(join(job.dir, 'collect-'));
      const files: OutputArtifact[] = [];
      try {
        const { stdout } = await exec('debugfs', ['-R', 'ls -p /outputs', workDisk], { timeout: 5_000 });
        for (const line of stdout.split('\n')) {
          const parts = line.split('/');
          const name = parts[5]?.trim();
          if (!name || name === '.' || name === '..' || name === '.servix-status.json' || name === '.servix-stdout.log') {
            continue;
          }
          const dumpPath = join(tmpOut, name.replace(/[^a-zA-Z0-9_.-]/g, '_'));
          await exec('debugfs', ['-R', `dump /outputs/${name} ${dumpPath}`, workDisk], { timeout: 5_000 });
          const buf = await readFile(dumpPath);
          const digest = createHash('sha256').update(buf).digest('hex');
          const include = opts?.includeContent && (!opts.maxBytes || buf.length <= opts.maxBytes);
          files.push({
            relativePath: name,
            sha256: digest,
            sizeBytes: buf.length,
            ...(include ? { dataBase64: buf.toString('base64') } : {}),
          });
        }
        return { files };
      } finally {
        await rm(tmpOut, { recursive: true, force: true }).catch(() => undefined);
      }
    });
  }

  async renewLease(id: string, leaseExpiresAt: number, leaseSeq?: number) {
    return this.locked(allocationKey(id), async () => {
      const job = this.job(id);
      if (job.stopping || job.state === 'reconciling') throw new Error('KVM workload is terminating');
      const now = Date.now();
      if (now >= job.leaseExpiresAt) throw new Error('KVM lease already expired');
      if (typeof leaseSeq === 'number' && leaseSeq <= job.leaseSeq) throw new Error('Stale lease sequence');
      job.leaseExpiresAt = Math.min(job.hardDeadlineAt, leaseExpiresAt);
      job.leaseSeq = typeof leaseSeq === 'number' ? leaseSeq : job.leaseSeq + 1;
      clearTimeout(job.leaseTimer);
      job.leaseTimer = setTimeout(() => {
        void this.terminateExecution(job.id, 'timeout');
      }, Math.max(100, job.leaseExpiresAt - now));
      job.leaseTimer.unref();
      return { allocationId: job.id, leaseExpiresAt: job.leaseExpiresAt, leaseSeq: job.leaseSeq };
    });
  }

  async enforceExpiredLeases(): Promise<number> {
    const now = Date.now();
    const expired = [...this.jobs.values()].filter((j) => !j.stopping && (now >= j.leaseExpiresAt || now >= j.hardDeadlineAt));
    if (!expired.length) return 0;
    const res = await Promise.all(expired.map((j) => this.terminateExecution(j.id, 'timeout')));
    return res.filter((r) => r.ok).length;
  }

  async inspectResources(id: string) {
    const job = this.job(id);
    const out = await virsh(['dominfo', job.domainName]).catch(() => null);
    return out ? { domainName: job.domainName, dominfo: out } : null;
  }

  private async remove(job: KvmJob): Promise<CleanupVerificationResult> {
    const id = job.id;
    try {
      await virsh(['destroy', job.domainName]).catch(() => undefined);
      await virsh(['undefine', job.domainName]).catch(() => undefined);
      const stillDefined = await virsh(['dominfo', job.domainName]).then(
        () => true,
        () => false,
      );
      const workspaceRemoved = !stillDefined && (await removeIsolatedWorkspace(job.dir));
      if (job.vmDir !== job.dir) {
        await rm(job.vmDir, { recursive: true, force: true }).catch(() => undefined);
      }
      const ok = !stillDefined && workspaceRemoved;
      const proof: CleanupVerificationResult = {
        allocationId: id,
        ok,
        terminated: !stillDefined,
        remainingPids: stillDefined ? 1 : 0,
        cgroupRemoved: !stillDefined,
        workspaceRemoved,
        containerRemoved: !stillDefined,
        error: ok ? null : 'KVM domain or workspace cleanup incomplete',
      };
      if (ok) {
        await rm(job.marker, { force: true }).catch(() => undefined);
        clearTimeout(job.timer);
        clearTimeout(job.leaseTimer);
        this.jobs.delete(id);
        this.proofs.set(id, proof);
        if (this.proofs.size > 4096) this.proofs.delete(this.proofs.keys().next().value!);
      } else {
        job.state = 'reconciling';
      }
      return proof;
    } catch (err) {
      job.state = 'reconciling';
      return unverified(id, String(err));
    }
  }

  terminateExecution(id: string, _reason: WorkloadStopReason) {
    const key = allocationKey(id);
    this.fence([key]);
    const existing = this.jobs.get(key);
    if (existing) existing.stopping = true;
    return this.locked(key, async () => {
      const active = this.jobs.get(key);
      return active ? this.remove(active) : this.proofs.get(key) ?? unverified(key, 'Unknown KVM allocation');
    });
  }

  cancel(id: string) {
    return this.terminateExecution(id, 'user');
  }
  terminate(id: string) {
    return this.terminateExecution(id, 'user');
  }
  cleanup(id: string) {
    return this.terminateExecution(id, 'user');
  }

  async terminateAll(reason: WorkloadStopReason): Promise<number> {
    const results = await Promise.all([...this.jobs.keys()].map((id) => this.terminateExecution(id, reason)));
    return results.filter((r) => r.ok).length;
  }

  async reconcile(roots: string[]) {
    const results: CleanupVerificationResult[] = [];
    for (const root of roots) {
      if (!isSafeStorageRoot(root)) continue;
      const markers = markerDir(root);
      if (await pathAbsent(markers)) continue;
      for (const entry of await readdir(markers, { withFileTypes: true })) {
        if (!entry.isFile()) continue;
        const id = allocationKey(entry.name);
        const r = await this.locked(id, async () => {
          const cur = this.jobs.get(id);
          if (cur) return cur.state === 'reconciling' ? this.remove(cur) : undefined;
          const job: KvmJob = {
            id,
            domainName: domainNameFor(id),
            reservationId: id,
            leaseExpiresAt: 0,
            hardDeadlineAt: 0,
            leaseSeq: 1,
            root,
            dir: workspace(root, id),
            vmDir: (await exists('/var/lib/libvirt')) ? join(kvmWorkRoot, `alloc-${id}`) : workspace(root, id),
            marker: join(markers, id),
            state: 'reconciling',
            stopping: true,
          };
          this.jobs.set(id, job);
          return this.remove(job);
        });
        if (r) results.push(r);
      }
    }
    return results;
  }
}
