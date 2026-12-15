// Author: RAUSHAN KUMAR CHAUDHARY
import { execFile } from 'node:child_process';
import net from 'node:net';
import { stat, readFile, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import { ComputeCgroupManager, isCgroupTeardownError, parseCpuMax, resolveBlockDevicePath } from '../cgroups/cgroup-manager.js';
import { collectOutputManifest, stageArtifacts } from '../isolation/artifacts.js';
import { allocationKey, assertManagedDirectory, createIsolatedWorkspace, isSafeStorageRoot, pathAbsent, removeIsolatedWorkspace, secureDirectory } from '../isolation/workspace.js';
import type { ComputeRuntimeDriver, WorkloadSpec } from './driver.js';
import { containerCgroup, discoverContainers, dockerCommand, dockerCommandOk, inspectContainer, removeContainer, type ContainerInspection } from './docker-inspect.js';
import { DockerImagePreparer } from './image-preparer.js';
import { WorkloadLaunchFence, unverified, type CleanupVerificationResult, type WorkloadStopReason } from './registry.js';

const exec = promisify(execFile);
const digestPattern = /^sha256:[0-9a-f]{64}$/;
const allowedKeys = new Set(['allocationId', 'reservationId', 'leaseExpiresAt', 'leaseSeq', 'expectedConfigRevision', 'servicePort', 'bindHostPort', 'runtime', 'image', 'imageDigest', 'networkAccess', 'selfOrigin', 'command', 'arguments', 'env', 'inputs',
  'cpuMillicores', 'memoryBytes', 'maxStorageBytes', 'diskReadBps', 'diskWriteBps', 'pidsLimit', 'maxDurationSec', 'maxLogBytes']);

async function pickEphemeralLoopbackPort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
    srv.on('error', reject);
  });
}
const forbiddenEnvPrefixes = ['LD_', 'DOCKER_', 'NODE_OPTIONS', 'PYTHONPATH', 'PATH', 'HOME'];
const bounds = {
  cpuMillicores: [10, 64000], memoryBytes: [6 * 1024 ** 2, 64 * 1024 ** 3], maxStorageBytes: [1, 10 * 1024 ** 3],
  pidsLimit: [1, 4096], maxDurationSec: [1, 86400], maxLogBytes: [1, 1024 ** 2],
} as const;

interface Job {
  id: string;
  reservationId: string;
  leaseExpiresAt: number;
  hardDeadlineAt: number;
  leaseSeq: number;
  root: string;
  dir: string;
  marker: string;
  spec?: WorkloadSpec;
  state: 'preparing' | 'preparing_env' | 'prepared' | 'starting' | 'running' | 'reconciling';
  containerId?: string;
  cgroupPath?: string;
  hostPort?: number;
  inputBytes: number;
  timer?: NodeJS.Timeout;
  leaseTimer?: NodeJS.Timeout;
  stopping: boolean;
}

const name = (id: string) => 'servix-workload-' + id;
const markerDir = (root: string) => join(root, 'docker-allocations');
const workspace = (root: string, id: string) => join(root, 'workspaces', 'alloc-' + id);

async function unmountJobDirectories(job: Pick<Job, 'dir' | 'id'>) {
  const mounts = await readFile('/proc/self/mountinfo', 'utf8');
  for (const child of ['outputs', 'tmp']) {
    const dir = join(job.dir, child);
    const escaped = dir.replace(/\\/g, '\\134').replace(/ /g, '\\040');
    const matches = mounts.split('\n').filter(item => item.split(' ')[4] === escaped);
    if (!matches.length) continue;
    if (matches.length !== 1 || !matches[0]!.includes(` - tmpfs servix-${job.id} `)) throw new Error('Unexpected workspace mount');
    await exec('umount', ['--', dir]);
  }
}

export class DockerWorkloadDriver implements ComputeRuntimeDriver {
  private readonly launchFence = new WorkloadLaunchFence();
  fence(ids: string[]) { this.launchFence.add(ids); }
  readonly runtimeKind = 'docker';
  private readonly jobs = new Map<string, Job>();
  private readonly operations = new Map<string, Promise<unknown>>();
  private readonly proofs = new Map<string, CleanupVerificationResult>();

  readonly imagePreparer: DockerImagePreparer;

  updateImagePolicy(policy: Parameters<DockerImagePreparer['updatePolicy']>[0]) {
    this.imagePreparer.updatePolicy(policy);
  }

  constructor(private readonly cgroups: ComputeCgroupManager, private readonly approvedRoots: () => string[],
    private readonly mayStart: (spec: WorkloadSpec) => boolean = () => true,
    imagePreparer?: DockerImagePreparer,
    private readonly maxArtifactCacheBytes: () => number = () => 2 * 1024 ** 3) {
    this.imagePreparer = imagePreparer ?? new DockerImagePreparer('/tmp/servix-compute-state');
  }

  validate(input: unknown): WorkloadSpec {
    if (!input || typeof input !== 'object' || Object.keys(input).some(key => !allowedKeys.has(key))) throw new Error('Unsupported workload option');
    const spec = input as WorkloadSpec;
    allocationKey(spec.allocationId);
    if (typeof spec.image !== 'string' || spec.image.length > 300) throw new Error('Invalid image reference');
    const [repository, pinned, extra] = spec.image.split('@');
    const digest = spec.imageDigest ?? pinned;
    if (!repository || !/^[a-z0-9][a-z0-9._:/-]*$/i.test(repository) || !digest || !digestPattern.test(digest) ||
        extra !== undefined || (pinned !== undefined && pinned !== digest)) throw new Error('Pinned Docker image digest required');
    if (spec.networkAccess !== undefined && !['none', 'restricted_egress'].includes(spec.networkAccess)) throw new Error('Invalid network mode');
    if (spec.command !== undefined && (!Array.isArray(spec.command) || spec.command.length > 128 ||
        spec.command.some(v => typeof v !== 'string' || v.includes('\0') || v.length > 16384))) throw new Error('Invalid command');
    if (spec.arguments !== undefined && (!Array.isArray(spec.arguments) || spec.arguments.length > 128 ||
        spec.arguments.some(v => typeof v !== 'string' || v.includes('\0') || v.length > 4096))) throw new Error('Invalid arguments');
    if (spec.env !== undefined) {
      if (!spec.env || typeof spec.env !== 'object' || Array.isArray(spec.env) || Object.keys(spec.env).length > 32) throw new Error('Invalid workload env');
      for (const [k, v] of Object.entries(spec.env)) {
        if (!/^[A-Z_][A-Z0-9_]{0,63}$/.test(k) || forbiddenEnvPrefixes.some(p => k === p || k.startsWith(p))) throw new Error('Forbidden env key: ' + k);
        if (typeof v !== 'string' || /[\0\r\n]/.test(v) || v.length > 8192) throw new Error('Invalid env value for ' + k);
      }
    }
    for (const key of Object.keys(bounds) as (keyof typeof bounds)[]) {
      if (!Number.isSafeInteger(spec[key]) || spec[key] < bounds[key][0] || spec[key] > bounds[key][1]) throw new Error('Invalid workload limit: ' + key);
    }
    if (spec.diskReadBps != null && (!Number.isSafeInteger(spec.diskReadBps) || spec.diskReadBps < 1024 || spec.diskReadBps > 100 * 1024 ** 3)) {
      throw new Error('Invalid workload limit: diskReadBps');
    }
    if (spec.diskWriteBps != null && (!Number.isSafeInteger(spec.diskWriteBps) || spec.diskWriteBps < 1024 || spec.diskWriteBps > 100 * 1024 ** 3)) {
      throw new Error('Invalid workload limit: diskWriteBps');
    }
    if (spec.servicePort != null && (!Number.isSafeInteger(spec.servicePort) || spec.servicePort < 80 || spec.servicePort > 65535)) {
      throw new Error('Invalid workload limit: servicePort');
    }
    if (spec.bindHostPort != null && (!Number.isSafeInteger(spec.bindHostPort) || spec.bindHostPort < 1024 || spec.bindHostPort > 65535)) {
      throw new Error('Invalid workload limit: bindHostPort');
    }
    if (spec.inputs !== undefined && (!Array.isArray(spec.inputs) || spec.inputs.length > 128 || spec.inputs.some(item =>
      !item || typeof item !== 'object' || Object.keys(item).some(k => !['relativePath', 'sha256', 'dataBase64', 'format', 'transferMode'].includes(k)) ||
      (item.format !== undefined && !['file', 'tar'].includes(item.format))))) throw new Error('Invalid workload inputs');
    return { ...spec, image: repository + '@' + digest };
  }

  activeCount() { return this.jobs.size; }
  listActive() { return [...this.jobs.entries()].map(([allocationId, job]) => ({ allocationId, selfOrigin: job.spec?.selfOrigin })); }

  private locked<T>(id: string, fn: () => Promise<T>): Promise<T> {
    const previous = this.operations.get(id) ?? Promise.resolve();
    const current = previous.catch(() => undefined).then(fn);
    this.operations.set(id, current);
    return current.finally(() => { if (this.operations.get(id) === current) this.operations.delete(id); });
  }

  private job(id: string) {
    const job = this.jobs.get(allocationKey(id));
    if (!job) throw new Error('Unknown workload allocation');
    return job;
  }

  private admit(job: Job) {
    if (!job.spec || job.stopping || !this.mayStart(job.spec)) throw new Error('Workload admission denied');
    return job.spec;
  }

  async prepare(input: unknown) {
    const spec = this.validate(input);
    const id = spec.allocationId;
    const root = this.approvedRoots().find(isSafeStorageRoot);
    if (!root) throw new Error('Allocation unavailable: no approved storage root');
    if (this.launchFence.has(id) || this.jobs.has(id) || this.proofs.has(id)) {
      throw new Error('Allocation unavailable: duplicate allocationId');
    }
    if (!this.mayStart(spec)) throw new Error('Allocation unavailable: protection policy blocked admission');
    const now = Date.now();
    if (spec.leaseExpiresAt != null && (!Number.isSafeInteger(spec.leaseExpiresAt) || spec.leaseExpiresAt <= now)) {
      throw new Error('Invalid or expired workload lease');
    }
    if (spec.servicePort != null && !spec.leaseExpiresAt) throw new Error('Service replicas require an explicit lease');
    const hardDeadlineAt = spec.servicePort != null ? Number.MAX_SAFE_INTEGER : now + (spec.maxDurationSec + 15) * 1000;
    const leaseExpiresAt = typeof spec.leaseExpiresAt === 'number' && spec.leaseExpiresAt > now ? spec.leaseExpiresAt : hardDeadlineAt + 30_000;
    const job: Job = {
      id,
      reservationId: spec.reservationId ?? id,
      leaseExpiresAt,
      hardDeadlineAt,
      leaseSeq: typeof spec.leaseSeq === 'number' ? spec.leaseSeq : 1,
      root,
      dir: workspace(root, id),
      marker: join(markerDir(root), id),
      spec,
      state: 'preparing',
      inputBytes: 0,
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
        if (!(await pathAbsent(job.dir))) throw new Error('Workspace already exists');
        await writeFile(job.marker, JSON.stringify({
          reservationId: job.reservationId,
          leaseExpiresAt: job.leaseExpiresAt,
          hardDeadlineAt: job.hardDeadlineAt,
          leaseSeq: job.leaseSeq,
        }), { flag: 'wx', mode: 0o600 });
        markerOwned = true;
        await createIsolatedWorkspace({ allocationId: id, approvedPaths: [root] });
        dirOwned = true;
        job.inputBytes = await stageArtifacts(root, join(job.dir, 'inputs'), spec.inputs ?? [], spec.maxStorageBytes, this.maxArtifactCacheBytes());
        this.admit(job);
        job.state = 'preparing_env';
        await this.imagePreparer.ensureImage(spec.image, id);
        this.admit(job);
        job.spec = { ...spec, inputs: undefined };
        job.state = 'prepared';
        return { allocationId: id, state: job.state };
      } catch (error) {
        job.state = 'reconciling';
        if (dirOwned && !await removeIsolatedWorkspace(job.dir)) throw new Error('Failed to remove partial workspace');
        if (markerOwned) await rm(job.marker);
        this.jobs.delete(id);
        throw error;
      }
    });
  }

  async start(id: string) {
    return this.locked(allocationKey(id), async () => {
      const job = this.job(id);
      const spec = this.admit(job);
      if (job.state !== 'prepared') throw new Error('Workload is not prepared');
      job.state = 'starting';
      try {
        const cgDriver = (await dockerCommandOk(['info', '--format', '{{.CgroupDriver}} {{.CgroupVersion}}'])).trim();
        if (!['systemd 2', 'cgroupfs 2'].includes(cgDriver)) throw new Error('Docker cgroups v2 required');
        const parent = cgDriver === 'systemd 2' ? this.cgroups.systemdSliceName : this.cgroups.cgroupfsBaseDir.slice('/sys/fs/cgroup'.length);
        // Mount bounded writable filesystems before Docker can bind them. Fail closed if this namespace
        // differs from the daemon host: the daemon must see the very same mounts and paths.
        const self = await stat('/proc/self/ns/mnt');
        const host = await stat('/proc/1/ns/mnt');
        if (self.ino !== host.ino || self.dev !== host.dev) throw new Error('Host mount namespace required for bounded workspace');
        const budget = Math.floor((spec.maxStorageBytes - job.inputBytes) / 8192) * 4096;
        if (budget < 4096) throw new Error('Insufficient writable workspace storage');
        for (const sub of ['outputs', 'tmp']) {
          const dir = join(job.dir, sub);
          if (await realpath(dir) !== dir) throw new Error('Unsafe workspace mount path');
          await exec('mount', ['-t', 'tmpfs', '-o', `size=${budget},nr_inodes=4096,uid=65534,gid=65534,mode=0700,nodev,nosuid,noexec`, 'servix-' + id, dir]);
        }
        // Restricted egress uses a site-provisioned internal Docker network. Only an
        // operator-provisioned proxy on that isolated network can forward traffic.
        // Approved replicated stateless service replicas bind loopback only (127.0.0.1:<hostPort>:<servicePort>).
        const network = spec.servicePort != null
          ? 'bridge'
          : spec.networkAccess === 'restricted_egress'
            ? 'servix-restricted-egress'
            : 'none';
        if (network === 'servix-restricted-egress' && (await dockerCommandOk(['network', 'inspect', '--format', '{{.Internal}} {{.Driver}}', network])).trim() !== 'true bridge') {
          throw new Error('Restricted egress network must be an internal bridge');
        }
        const hostPort = spec.servicePort != null ? (spec.bindHostPort ?? await pickEphemeralLoopbackPort()) : undefined;
        job.hostPort = hostPort;
        const args = ['create', '--pull=never', '--name', name(id), '--label', 'servix.compute.allocation=' + id,
          '--user=65534:65534', '--cap-drop=ALL', '--security-opt=no-new-privileges', '--read-only', '--no-healthcheck',
          '--network=' + network, ...(hostPort != null && spec.servicePort != null ? ['--publish', `127.0.0.1:${hostPort}:${spec.servicePort}`] : []),
          '--cgroup-parent', parent, '--cpus', String(spec.cpuMillicores / 1000),
          '--memory', String(spec.memoryBytes), '--memory-swap', String(spec.memoryBytes), '--pids-limit', String(spec.pidsLimit),
          '--log-driver=json-file', '--log-opt', 'max-size=' + spec.maxLogBytes, '--log-opt', 'max-file=1',
          '--tmpfs=/tmp:rw,noexec,nosuid,nodev,size=' + Math.min(Math.floor(spec.memoryBytes / 4), 16777216)];
        for (const sub of ['inputs', 'outputs', 'tmp']) {
          args.push('--mount', `type=bind,source=${join(job.dir, sub)},target=/workspace/${sub}${sub === 'inputs' ? ',readonly' : ''}`);
        }
        if (spec.diskReadBps || spec.diskWriteBps) {
          const blk = await resolveBlockDevicePath(job.root);
          if (blk) {
            if (spec.diskReadBps) args.push('--device-read-bps', `${blk.devPath}:${spec.diskReadBps}`);
            if (spec.diskWriteBps) args.push('--device-write-bps', `${blk.devPath}:${spec.diskWriteBps}`);
          }
        }
        const [repoPart, expectedDigestPart = ''] = spec.image.split('@');
        const inspectedLocal =
          (await this.imagePreparer.inspectLocalImage(spec.image, expectedDigestPart)) ??
          (repoPart ? await this.imagePreparer.inspectLocalImage(repoPart, expectedDigestPart) : null);
        const localImage = inspectedLocal?.matched ? inspectedLocal.localId : '';
        if (!digestPattern.test(localImage)) throw new Error('Pinned image unavailable in local Docker store');
        this.admit(job);
        let envFile: string | undefined;
        try {
          if (spec.env && Object.keys(spec.env).length > 0) {
            envFile = job.marker + '.env';
            await writeFile(envFile, Object.entries(spec.env).map(([k, v]) => `${k}=${v}`).join('\n') + '\n', { mode: 0o600 });
            args.push('--env-file', envFile);
          }
          await dockerCommandOk([...args, localImage, ...(spec.command ?? []), ...(spec.arguments ?? [])], 120_000);
        } finally {
          if (envFile) await rm(envFile, { force: true }).catch(() => undefined);
        }
        const info = await inspectContainer(name(id), id);
        if (!info) throw new Error('Created container missing');
        job.containerId = info.Id;
        job.cgroupPath = containerCgroup(info, this.cgroups);
        await writeFile(job.marker + '.next', JSON.stringify({
          id: info.Id,
          parent,
          reservationId: job.reservationId,
          leaseExpiresAt: job.leaseExpiresAt,
          hardDeadlineAt: job.hardDeadlineAt,
          leaseSeq: job.leaseSeq,
        }), { mode: 0o600 });
        await rename(job.marker + '.next', job.marker);
        this.verifySettings(info, job, spec, parent, network);
        this.admit(job);
        if (Date.now() >= job.leaseExpiresAt) throw new Error('Reservation lease expired before container start');
        if (spec.servicePort == null) {
          job.timer = setTimeout(() => { void this.terminateExecution(id, 'timeout'); }, spec.maxDurationSec * 1000);
          job.timer.unref();
        }
        const leaseRemainingMs = Math.max(100, job.leaseExpiresAt - Date.now());
        job.leaseTimer = setTimeout(() => { void this.terminateExecution(id, 'timeout'); }, leaseRemainingMs);
        job.leaseTimer.unref();
        await dockerCommandOk(['start', info.Id]);
        job.state = 'running';
        // Docker installs OCI limits before exec; check live kernel files too for workloads
        // still running after start returns. A short command can already have exited.
        await this.verifyKernel(job, spec);
        return await this.getStatus(id);
      } catch (error) {
        await this.remove(job);
        throw error;
      }
    });
  }

  private verifySettings(info: ContainerInspection, job: Job, spec: WorkloadSpec, parent: string, network: string) {
    const h = info.HostConfig;
    if (info.State.Status !== 'created' || info.Config.User !== '65534:65534' || h.Privileged || !h.ReadonlyRootfs ||
        !h.CapDrop.includes('ALL') || !h.SecurityOpt.some(v => /^no-new-privileges(?::true)?$/.test(v)) ||
        h.CgroupParent !== parent || h.NetworkMode !== network || h.Memory !== spec.memoryBytes || h.MemorySwap !== spec.memoryBytes ||
        h.PidsLimit !== spec.pidsLimit || h.NanoCpus !== spec.cpuMillicores * 1_000_000 ||
        !h.Tmpfs?.['/tmp']?.includes('size=') || info.Mounts.filter(m => m.Type !== 'tmpfs').length !== 3 ||
        !['inputs', 'outputs', 'tmp'].every(sub => info.Mounts.some(m => m.Type === 'bind' && m.Source === join(job.dir, sub) &&
          m.Destination === '/workspace/' + sub && m.RW === (sub !== 'inputs')))) throw new Error('Docker isolation readback mismatch');
  }

  private async verifyKernel(job: Job, spec: WorkloadSpec) {
    try {
      const [cpu, memory, swap, pids] = await Promise.all(['cpu.max', 'memory.max', 'memory.swap.max', 'pids.max']
        .map(file => readFile(join(job.cgroupPath!, file), 'utf8')));
      if (parseCpuMax(cpu!) !== spec.cpuMillicores || Number(memory) !== spec.memoryBytes || Number(swap) !== 0 ||
          Number(pids) !== spec.pidsLimit) throw new Error('Kernel limit readback mismatch');
    } catch (error) {
      if (!isCgroupTeardownError(error)) throw error;
      // Short jobs can lose their cgroup before Docker publishes the exit.
      // Retry only that transition, always against the same owned container.
      for (const delay of [0, 10, 25, 50, 100, 200]) {
        if (delay) await sleep(delay);
        const info = await inspectContainer(job.containerId!, job.id);
        if (!info || info.Id !== job.containerId) break;
        if (info.State.Status === 'exited' && info.State.Running === false) return;
        if (info.State.Status !== 'running' || !info.State.Running || job.stopping) break;
      }
      throw new Error('Cannot verify kernel limits without a confirmed container exit', { cause: error });
    }
  }

  async getStatus(id: string) {
    const job = this.job(id);
    if (job.state !== 'running') return { allocationId: id, state: job.state, hostPort: job.hostPort };
    if (job.stopping) return { allocationId: id, state: 'reconciling', hostPort: job.hostPort };
    const info = await inspectContainer(job.containerId!, id);
    if (!info) throw new Error('Managed container missing');
    const stats = job.spec?.servicePort && info.State.Running ? await this.inspectResources(id).catch(() => null) : null;
    return { allocationId: id, state: info.State.Status, exitCode: info.State.ExitCode, hostPort: job.hostPort,
      ...(stats?.cpuUsageUsec != null ? { cpuUsageUsec: stats.cpuUsageUsec } : {}) };
  }

  async readLogs(id: string, tail = 200) {
    const job = this.job(id);
    if (!Number.isInteger(tail) || tail < 1 || tail > 4096) throw new Error('Invalid log tail');
    if (!job.containerId || !job.spec) return { logs: '' };
    const info = await inspectContainer(job.containerId, id);
    if (!info) throw new Error('Managed container missing');
    const result = await dockerCommand(['logs', '--tail', String(tail), info.Id]);
    if (result.code !== 0) throw new Error('Cannot read workload logs');
    let logs = result.out + result.err;
    const secrets = info.Config.Env.map(v => v.slice(v.indexOf('=') + 1)).filter(Boolean).sort((a,b) => b.length - a.length);
    for (const value of secrets) logs = logs.replaceAll(value, '[redacted]');
    const bytes = Buffer.from(logs);
    const bounded = bytes.subarray(Math.max(0, bytes.length - job.spec.maxLogBytes));
    // UTF-8 truncation must not expand into extra replacement bytes.
    let start = 0;
    while (start < bounded.length && (bounded[start]! & 0xc0) === 0x80) start++;
    return { logs: bounded.subarray(start).toString() };
  }

  async collectResults(id: string, opts?: { includeContent?: boolean; maxBytes?: number }) {
    return this.locked(allocationKey(id), async () => {
      const job = this.job(id);
      if ((await this.getStatus(id)).state !== 'exited' || !job.spec) throw new Error('Workload has not exited');
      const remaining = Math.max(0, job.spec.maxStorageBytes - job.inputBytes);
      return {
        files: await collectOutputManifest(join(job.dir, 'outputs'), remaining, {
          includeContent: opts?.includeContent,
          maxContentBytes: opts?.maxBytes,
          cacheRoot: job.root,
          durable: job.spec.selfOrigin === true,
          maxCacheBytes: this.maxArtifactCacheBytes(),
        }),
      };
    });
  }

  async renewLease(id: string, leaseExpiresAt: number, leaseSeq?: number) {
    return this.locked(allocationKey(id), async () => {
      const job = this.job(id);
      if (job.stopping || job.state === 'reconciling') throw new Error('Workload is terminating; lease cannot be renewed');
      const now = Date.now();
      if (now >= job.leaseExpiresAt) throw new Error('Workload lease already expired');
      if (typeof leaseSeq === 'number' && leaseSeq <= job.leaseSeq) {
        throw new Error('Stale lease sequence rejected');
      }
      if (!Number.isFinite(leaseExpiresAt) || leaseExpiresAt <= now) {
        throw new Error('Invalid lease expiration timestamp');
      }
      job.leaseExpiresAt = Math.min(job.hardDeadlineAt, leaseExpiresAt);
      job.leaseSeq = typeof leaseSeq === 'number' ? leaseSeq : job.leaseSeq + 1;
      clearTimeout(job.leaseTimer);
      job.leaseTimer = setTimeout(() => { void this.terminateExecution(job.id, 'timeout'); }, Math.max(100, job.leaseExpiresAt - now));
      job.leaseTimer.unref();
      // Restart always reclaims the container. Preserve the immutable Docker identity
      // and cgroup parent recorded before start, even if a renewal is interrupted.
      return { allocationId: job.id, leaseExpiresAt: job.leaseExpiresAt, leaseSeq: job.leaseSeq };
    });
  }

  async enforceExpiredLeases(): Promise<number> {
    const now = Date.now();
    const expired = [...this.jobs.values()].filter((j) => !j.stopping && (now >= j.leaseExpiresAt || now >= j.hardDeadlineAt));
    if (!expired.length) return 0;
    const results = await Promise.all(expired.map((j) => this.terminateExecution(j.id, 'timeout')));
    return results.filter((r) => r.ok).length;
  }

  async inspectResources(id: string) {
    const job = this.job(id);
    return job.cgroupPath ? this.cgroups.readStats(job.cgroupPath) : null;
  }

  private async remove(job: Job): Promise<CleanupVerificationResult> {
    const id = job.id;
    try {
      const ref = job.containerId ?? name(id);
      const info = await inspectContainer(ref, id);
      if (info) job.cgroupPath = containerCgroup(info, this.cgroups);
      const containerRemoved = await removeContainer(ref, id);
      const cg = containerRemoved ? await this.cgroups.killAndRemoveAllocation({ cgroupPath: job.cgroupPath }) : { killed: false, remainingPids: -1 };
      const cgroupRemoved = cg.killed && (!job.cgroupPath || await pathAbsent(job.cgroupPath));
      let workspaceRemoved = false;
      if (containerRemoved && cgroupRemoved) {
        await unmountJobDirectories(job);
        workspaceRemoved = await removeIsolatedWorkspace(job.dir);
      }
      const ok = containerRemoved && cgroupRemoved && cg.remainingPids === 0 && workspaceRemoved;
      const proof = { allocationId: id, ok, terminated: containerRemoved && cg.killed, remainingPids: cg.remainingPids,
        cgroupRemoved, workspaceRemoved, containerRemoved, error: ok ? null : 'Workload cleanup incomplete' };
      if (ok) {
        await rm(job.marker + '.env', { force: true });
        await rm(job.marker + '.next', { force: true });
        await rm(job.marker, { force: true });
        clearTimeout(job.timer);
        clearTimeout(job.leaseTimer);
        this.jobs.delete(id);
        this.proofs.set(id, proof);
        if (this.proofs.size > 4096) this.proofs.delete(this.proofs.keys().next().value!);
      } else job.state = 'reconciling';
      return proof;
    } catch (e) {
      job.state = 'reconciling';
      return unverified(id, String(e));
    }
  }

  private async verifyUnregisteredCleanup(id: string): Promise<CleanupVerificationResult> {
    try {
      const containerRemoved = await removeContainer(name(id), id);
      if (!containerRemoved) return unverified(id, 'Orphaned container still present');
      const managed = await this.cgroups.listManagedAllocations();
      let remainingPids = 0;
      let cgroupRemoved = true;
      for (const entry of managed) {
        if (entry.allocationId !== id) continue;
        const cg = await this.cgroups.killAndRemoveAllocation({ cgroupPath: entry.cgroupPath });
        remainingPids += Math.max(0, cg.remainingPids);
        if (!cg.killed || cg.remainingPids !== 0 || !(await pathAbsent(entry.cgroupPath))) {
          cgroupRemoved = false;
        }
      }
      if (!cgroupRemoved || remainingPids !== 0) {
        return {
          allocationId: id,
          ok: false,
          terminated: false,
          remainingPids,
          cgroupRemoved,
          workspaceRemoved: false,
          containerRemoved,
          error: 'Orphaned cgroup or processes still present',
        };
      }
      let workspaceRemoved = true;
      for (const root of this.approvedRoots().filter(isSafeStorageRoot)) {
        const wsDir = workspace(root, id);
        const mkFile = join(markerDir(root), id);
        if (!(await pathAbsent(wsDir))) {
          await assertManagedDirectory(join(root, 'workspaces'));
          await unmountJobDirectories({ id, dir: wsDir });
          if (!(await removeIsolatedWorkspace(wsDir))) {
            workspaceRemoved = false;
            continue;
          }
        }
        if (!(await pathAbsent(markerDir(root)))) {
          await assertManagedDirectory(markerDir(root));
          await rm(mkFile + '.env', { force: true });
          await rm(mkFile + '.next', { force: true });
          await rm(mkFile, { force: true });
        }
        if (!(await pathAbsent(mkFile))) workspaceRemoved = false;
      }
      if (!workspaceRemoved) {
        return unverified(id, 'Orphaned workspace directory still present');
      }
      const proof: CleanupVerificationResult = {
        allocationId: id,
        ok: true,
        terminated: true,
        remainingPids: 0,
        cgroupRemoved: true,
        workspaceRemoved: true,
        containerRemoved: true,
        error: null,
      };
      this.proofs.set(id, proof);
      if (this.proofs.size > 4096) this.proofs.delete(this.proofs.keys().next().value!);
      return proof;
    } catch (e) {
      return unverified(id, String(e));
    }
  }

  terminateExecution(id: string, _reason: WorkloadStopReason) {
    const key = allocationKey(id);
    const job = this.jobs.get(key);
    this.fence([id]);
    this.imagePreparer.cancelByAllocation(key);
    if (job) {
      job.stopping = true;
      if (job.state === 'starting' && job.containerId) {
        // A blocked start acknowledgement cannot delay the independent stop timer.
        void removeContainer(job.containerId, id).catch(() => undefined);
      }
    }
    return this.locked(id, async () => {
      const active = this.jobs.get(key);
      if (active) return this.remove(active);
      const cached = this.proofs.get(key);
      if (cached) return cached;
      return this.verifyUnregisteredCleanup(key);
    });
  }

  cancel(id: string) { return this.terminateExecution(id, 'user'); }
  terminate(id: string) { return this.terminateExecution(id, 'user'); }
  cleanup(id: string) { return this.terminate(id); }
  async terminateAll(reason: WorkloadStopReason) {
    const results = await Promise.all([...this.jobs.keys()].map(id => this.terminateExecution(id, reason)));
    return results.filter(r => r.ok).length;
  }

  async reconcile(roots: string[]) {
    const results = [];
    for (const root of roots) {
      if (!isSafeStorageRoot(root)) throw new Error('Unsafe recovery root');
      const markers = markerDir(root);
      if (await pathAbsent(markers)) continue;
      await assertManagedDirectory(root);
      await assertManagedDirectory(markers);
      const seen = new Set<string>();
      for (const entry of await readdir(markers, { withFileTypes: true })) {
        if (!entry.isFile()) throw new Error('Invalid recovery marker');
        const id = allocationKey(entry.name.replace(/\.(env|next)$/, ''));
        if (seen.has(id)) continue;
        seen.add(id);
        const result = await this.locked(id, async () => {
          const current = this.jobs.get(id);
          if (current) return current.state === 'reconciling' ? this.remove(current) : undefined;
          const marker = join(markers, id);
          if (await pathAbsent(marker)) {
            await rm(marker + '.env', { force: true });
            await rm(marker + '.next', { force: true });
            return;
          }
          const raw = await readFile(marker, 'utf8');
          const job: Job = {
            id,
            reservationId: id,
            leaseExpiresAt: 0,
            hardDeadlineAt: 0,
            leaseSeq: 1,
            root,
            marker,
            dir: workspace(root, id),
            state: 'reconciling',
            stopping: true,
            inputBytes: 0,
          };
          if (raw) {
            const record = JSON.parse(raw);
            if (record.id && !/^[a-f0-9]{64}$/.test(record.id)) throw new Error('Invalid container recovery ID');
            if (record.id) {
              job.containerId = record.id;
              // Older renewals recorded the full cgroup path. Accept only the exact
              // path derived from this container and a configured parent.
              for (const parent of [this.cgroups.systemdSliceName, this.cgroups.cgroupfsBaseDir.slice('/sys/fs/cgroup'.length)]) {
                const path = containerCgroup({ Id: record.id, HostConfig: { CgroupParent: parent } } as ContainerInspection, this.cgroups);
                if (record.parent === parent || record.parent === path) job.cgroupPath = path;
              }
              if (!job.cgroupPath) throw new Error('Unexpected container cgroup parent');
            }
          }
          this.jobs.set(id, job);
          return this.remove(job);
        }).catch(() => unverified(id, 'Cannot reconcile allocation marker'));
        if (result) results.push(result);
      }
    }
    for (const { id, info } of await discoverContainers('servix-workload-', this.cgroups)) {
      if (this.jobs.has(id)) continue;
      const root = roots.find(r => info.Mounts.some(m => m.Source === join(workspace(r, id), 'inputs')));
      if (!root) {
        results.push(unverified(id, 'Orphan workspace is outside known approved roots'));
        continue;
      }
      const job: Job = {
        id,
        reservationId: id,
        leaseExpiresAt: 0,
        hardDeadlineAt: 0,
        leaseSeq: 1,
        root,
        dir: workspace(root, id),
        marker: join(markerDir(root), id),
        state: 'reconciling',
        inputBytes: 0,
        stopping: true,
        containerId: info.Id,
        cgroupPath: containerCgroup(info, this.cgroups),
      };
      this.jobs.set(id, job);
      results.push(await this.terminate(id));
    }
    return results;
  }
}
