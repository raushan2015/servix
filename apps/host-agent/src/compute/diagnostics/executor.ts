import { spawn, type ChildProcess } from 'node:child_process';
import { access, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type {
  ComputeCleanupStatus,
  ComputeDiagnosticTemplate,
  ComputeExecutionRuntime,
} from '@servix/types';
import { read, readNum } from '../../fs-util.js';
import { hostCmd } from '../../host-cmd.js';
import { detectComputeCapabilities } from '../capabilities/detect.js';
import {
  ComputeCgroupManager,
  formatCpuQuotaPct,
  parseCpuMax,
  resolveBlockMajorMinor,
  type CgroupStatsSnapshot,
} from '../cgroups/cgroup-manager.js';
import {
  createIsolatedWorkspace,
  removeIsolatedWorkspace,
} from '../isolation/workspace.js';

const exists = (p: string) => access(p).then(() => true, () => false);

export interface DiagnosticRunRequest {
  runId: string;
  allocationId: string;
  template: ComputeDiagnosticTemplate;
  runtime: ComputeExecutionRuntime;
  cpuMillicores: number;
  memoryBytes: number;
  storageBytes: number;
  diskReadBps: number | null;
  diskWriteBps: number | null;
  pidsLimit: number;
  durationSec: number;
  approvedStoragePaths: string[];
}

export interface DiagnosticRunResult {
  allocationId: string;
  status: 'passed' | 'failed' | 'cancelled' | 'terminated';
  cleanupStatus: ComputeCleanupStatus;
  cgroupPath: string | null;
  systemdUnit: string | null;
  containerId: string | null;
  tempDir: string;
  executionIdentity: string;
  appliedLimits: {
    cpuMillicores: number | null;
    memoryHighBytes: number | null;
    memoryMaxBytes: number | null;
    memorySwapMaxBytes: number | null;
    pidsMax: number | null;
    diskReadBps: number | null;
    diskWriteBps: number | null;
  };
  measurements: Record<string, unknown>;
  expectedBehavior: string;
  logs: string[];
  errorMessage: string | null;
}

interface ActiveExecution {
  runId: string;
  allocationId: string;
  runtime: ComputeExecutionRuntime;
  cgroupPath: string | null;
  systemdUnit: string | null;
  containerId: string | null;
  tempDir: string;
  child: ChildProcess | null;
  cancelledBy: 'user' | 'emergency_stop' | 'protection' | 'timeout' | null;
}

/**
 * Restricted diagnostic workload executor.
 * Strictly executes predefined, bounded Node.js verification tasks — never arbitrary commands or scripts.
 */
export class ComputeDiagnosticExecutor {
  private readonly active = new Map<string, ActiveExecution>();

  constructor(private readonly cgroups: ComputeCgroupManager) {}

  activeCount(): number {
    return this.active.size;
  }

  listActive(): { runId: string; allocationId: string; runtime: ComputeExecutionRuntime; cgroupPath: string | null }[] {
    return [...this.active.values()].map((a) => ({
      runId: a.runId,
      allocationId: a.allocationId,
      runtime: a.runtime,
      cgroupPath: a.cgroupPath,
    }));
  }

  /** Cancel or forcefully terminate one running diagnostic workload and verify cleanup. */
  async terminateExecution(allocationId: string, reason: 'user' | 'emergency_stop' | 'protection'): Promise<boolean> {
    const exec = this.active.get(allocationId);
    if (!exec) return true;
    exec.cancelledBy = reason;
    if (exec.child && !exec.child.killed) {
      exec.child.kill('SIGTERM');
    }
    if (exec.containerId) {
      await hostCmd(['docker', 'rm', '-f', exec.containerId], 5_000).catch(() => undefined);
    }
    await this.cgroups.killAndRemoveAllocation({
      cgroupPath: exec.cgroupPath,
      systemdUnit: exec.systemdUnit,
    });
    return true;
  }

  /** Terminate all active diagnostic workloads immediately (used by Emergency Stop & Protection Critical). */
  async terminateAll(reason: 'emergency_stop' | 'protection'): Promise<number> {
    const ids = [...this.active.keys()];
    for (const id of ids) {
      await this.terminateExecution(id, reason);
    }
    return ids.length;
  }

  async runDiagnostic(req: DiagnosticRunRequest): Promise<DiagnosticRunResult> {
    if (req.template === 'reservation_contention_verify') {
      throw new Error('reservation_contention_verify is orchestrated at the API reservation layer');
    }

    const caps = await detectComputeCapabilities();
    if (caps.cgroupsVersion !== 'v2') {
      throw new Error('Linux cgroups v2 is required for diagnostic resource enforcement');
    }
    if (req.runtime === 'kvm_libvirt') {
      throw new Error('KVM/libvirt diagnostic runtime is reserved for Phase 4; use restricted_host or docker');
    }
    if (req.runtime === 'docker' && !caps.dockerIsolationSupported) {
      throw new Error('Docker isolation is not available on this host');
    }

    const logs: string[] = [];
    const { dir: tempDir } = await createIsolatedWorkspace({
      allocationId: req.allocationId,
      approvedPaths: req.approvedStoragePaths,
    });
    logs.push(`Created isolated 0700 workspace: ${tempDir}`);

    const isRoot = typeof process.getuid === 'function' && process.getuid() === 0;
    const execIdentity = req.runtime === 'docker' ? 'container:65534:65534' : isRoot ? 'uid:65534:65534' : `uid:${process.getuid?.() ?? 'unknown'}`;

    const memMax = Math.max(32 * 1024 * 1024, req.memoryBytes);
    const memHigh = Math.max(24 * 1024 * 1024, Math.floor(memMax * 0.8));
    const pidsLimit = Math.max(4, req.pidsLimit);
    const durationSec = Math.min(60, Math.max(2, req.durationSec));
    const expectedBehavior = expectedBehaviorFor(req);

    if (req.template === 'cleanup_verify') {
      const removed = await removeIsolatedWorkspace(tempDir);
      const liveManaged = await this.cgroups.listManagedAllocations();
      const passed = removed && !liveManaged.some((m) => m.allocationId === req.allocationId);
      logs.push(`Verified workspace removal=${removed}, active managed cgroups=${liveManaged.length}`);
      return {
        allocationId: req.allocationId,
        status: passed ? 'passed' : 'failed',
        cleanupStatus: passed ? 'verified' : 'partial',
        cgroupPath: null,
        systemdUnit: null,
        containerId: null,
        tempDir,
        executionIdentity: execIdentity,
        appliedLimits: {
          cpuMillicores: req.cpuMillicores,
          memoryHighBytes: memHigh,
          memoryMaxBytes: memMax,
          memorySwapMaxBytes: 0,
          pidsMax: pidsLimit,
          diskReadBps: req.diskReadBps,
          diskWriteBps: req.diskWriteBps,
        },
        measurements: { workspaceRemoved: removed, managedOrphans: liveManaged.length },
        expectedBehavior,
        logs,
        errorMessage: passed ? null : 'Cleanup verification found residual state',
      };
    }

    let cgroupPath: string | null = null;
    let systemdUnit: string | null = null;
    let containerId: string | null = null;
    let child: ChildProcess | null = null;

    const execRecord: ActiveExecution = {
      runId: req.runId,
      allocationId: req.allocationId,
      runtime: req.runtime,
      cgroupPath: null,
      systemdUnit: null,
      containerId: null,
      tempDir,
      child: null,
      cancelledBy: null,
    };
    this.active.set(req.allocationId, execRecord);

    let appliedLimits: DiagnosticRunResult['appliedLimits'] = {
      cpuMillicores: null,
      memoryHighBytes: null,
      memoryMaxBytes: null,
      memorySwapMaxBytes: null,
      pidsMax: null,
      diskReadBps: req.diskReadBps,
      diskWriteBps: req.diskWriteBps,
    };

    let peakStats: CgroupStatsSnapshot | null = null;
    let exitCode: number | null = null;
    let exitSignal: string | null = null;
    let stdoutText = '';
    let stderrText = '';
    const startedMs = Date.now();
    let dynamicThrottleAppliedMillicores: number | null = null;
    let emergencyTriggered = false;

    let runError: string | null = null;
    let finalCleanupStatus: ComputeCleanupStatus = 'pending';
    try {
      const workerCode = buildPredefinedWorkerCode(req.template, {
        durationSec,
        memoryBytes: memMax,
        pidsLimit,
        storageBytes: req.storageBytes,
        tempDir: req.runtime === 'docker' ? '/workspace' : tempDir,
      });

      if (req.runtime === 'docker') {
        const cname = `servix-compute-diag-${req.allocationId.slice(0, 12)}`;
        containerId = cname;
        execRecord.containerId = cname;
        const dockerArgs = [
          'run',
          '--rm',
          '--name',
          cname,
          '--label',
          `servix.compute.allocation=${req.allocationId}`,
          '--cgroup-parent',
          caps.dockerCgroupDriver === 'systemd' ? this.cgroups.systemdSliceName : '/servix-compute',
          '--cpus',
          (req.cpuMillicores / 1000).toFixed(3),
          '--memory',
          String(memMax),
          '--memory-swap',
          String(memMax), // disables swap beyond RAM
          '--pids-limit',
          String(pidsLimit),
          '--cap-drop=ALL',
          '--security-opt=no-new-privileges',
          '--read-only',
          '--network=none',
          '--user=65534:65534',
          '--tmpfs=/tmp:rw,noexec,nosuid,size=16m',
          '-v',
          `${tempDir}:/workspace:rw`,
          'node:24-alpine',
          'node',
          '-e',
          workerCode,
        ];
        logs.push(`Starting hardened Docker diagnostic container ${cname}`);
        child = spawn('docker', dockerArgs, {
          stdio: ['ignore', 'pipe', 'pipe'],
          env: { PATH: process.env.PATH ?? '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin' },
        });
        appliedLimits = {
          cpuMillicores: req.cpuMillicores,
          memoryHighBytes: null,
          memoryMaxBytes: memMax,
          memorySwapMaxBytes: 0,
          pidsMax: pidsLimit,
          diskReadBps: req.diskReadBps,
          diskWriteBps: req.diskWriteBps,
        };
      } else if (caps.cgroupHierarchy === 'systemd_slice') {
        systemdUnit = `servix-compute-${req.allocationId.slice(0, 16)}.scope`;
        cgroupPath = `/sys/fs/cgroup/servix.slice/${this.cgroups.systemdSliceName}/${systemdUnit}`;
        execRecord.systemdUnit = systemdUnit;
        execRecord.cgroupPath = cgroupPath;

        const sdProps = [
          '--scope',
          `--slice=${this.cgroups.systemdSliceName}`,
          `--unit=${systemdUnit}`,
          '-p',
          `CPUQuota=${formatCpuQuotaPct(req.cpuMillicores)}`,
          '-p',
          'CPUWeight=50',
          '-p',
          `MemoryHigh=${memHigh}`,
          '-p',
          `MemoryMax=${memMax}`,
          '-p',
          'MemorySwapMax=0',
          '-p',
          `TasksMax=${pidsLimit}`,
        ];

        if (req.diskReadBps || req.diskWriteBps) {
          const majMin = await resolveBlockMajorMinor(tempDir);
          if (majMin && caps.ioMaxSupported) {
            if (req.diskReadBps) sdProps.push('-p', `IOReadBandwidthMax=/dev/block/${majMin} ${req.diskReadBps}`);
            if (req.diskWriteBps) sdProps.push('-p', `IOWriteBandwidthMax=/dev/block/${majMin} ${req.diskWriteBps}`);
          }
        }
        if (isRoot) {
          sdProps.push('--uid=65534', '--gid=65534');
        }

        const scriptFile = join(tempDir, 'diag-worker.mjs');
        await writeFile(scriptFile, workerCode, { mode: 0o644 });

        logs.push(`Starting systemd transient scope ${systemdUnit} under ${this.cgroups.systemdSliceName}`);
        child = spawn(
          'systemd-run',
          [...sdProps, '--', process.execPath, scriptFile],
          {
            cwd: tempDir,
            stdio: ['pipe', 'pipe', 'pipe'],
            env: { PATH: '/usr/local/bin:/usr/bin:/bin', HOME: tempDir },
          },
        );
      } else {
        // Direct cgroupfs v2 fallback with GO handshake so limits apply BEFORE workload runs
        const leaf = await this.cgroups.createLeafCgroup(
          {
            allocationId: req.allocationId,
            cpuMillicores: req.cpuMillicores,
            memoryMaxBytes: memMax,
            memoryHighBytes: memHigh,
            diskReadBps: req.diskReadBps,
            diskWriteBps: req.diskWriteBps,
            pidsLimit,
            storagePath: tempDir,
          },
          this.cgroups.cgroupfsBaseDir,
        );
        cgroupPath = leaf.cgroupPath;
        execRecord.cgroupPath = cgroupPath;
        appliedLimits = {
          cpuMillicores: leaf.appliedCpuMillicores,
          memoryHighBytes: leaf.appliedMemoryHighBytes,
          memoryMaxBytes: leaf.appliedMemoryMaxBytes,
          memorySwapMaxBytes: await readNum(`${cgroupPath}/memory.swap.max`),
          pidsMax: leaf.appliedPidsMax,
          diskReadBps: req.diskReadBps,
          diskWriteBps: req.diskWriteBps,
        };

        const scriptFile = join(tempDir, 'diag-worker.mjs');
        await writeFile(scriptFile, workerCode, { mode: 0o644 });

        logs.push(`Starting cgroupfs v2 isolated process in ${cgroupPath}`);
        child = spawn(process.execPath, [scriptFile], {
          cwd: tempDir,
          uid: isRoot ? 65534 : undefined,
          gid: isRoot ? 65534 : undefined,
          stdio: ['pipe', 'pipe', 'pipe'],
          env: { PATH: '/usr/local/bin:/usr/bin:/bin', HOME: tempDir, SERVIX_WAIT_GO: '1' },
        });
        if (child.pid) {
          await writeFile(`${cgroupPath}/cgroup.procs`, `${child.pid}\n`);
          child.stdin?.write('GO\n');
          child.stdin?.end();
        }
      }

      execRecord.child = child;
      child.stdout?.on('data', (chunk: Buffer) => {
        if (stdoutText.length < 16_384) stdoutText += chunk.toString('utf8');
      });
      child.stderr?.on('data', (chunk: Buffer) => {
        if (stderrText.length < 16_384) stderrText += chunk.toString('utf8');
      });

      const hardTimeout = setTimeout(() => {
        execRecord.cancelledBy = execRecord.cancelledBy ?? 'timeout';
        child?.kill('SIGKILL');
      }, (durationSec + 5) * 1000);

      // Sample live cgroup stats & handle dynamic_throttle_verify / emergency_stop_verify halfway
      const readLimitsOnce = async () => {
        if (!cgroupPath || !(await exists(cgroupPath))) return;
        if (appliedLimits.cpuMillicores != null) return;
        await writeFile(`${cgroupPath}/memory.oom.group`, '1\n').catch(() => {});
        const [cpuRaw, memMaxR, memHighR, swapR, pidsR] = await Promise.all([
          read(`${cgroupPath}/cpu.max`),
          readNum(`${cgroupPath}/memory.max`),
          readNum(`${cgroupPath}/memory.high`),
          readNum(`${cgroupPath}/memory.swap.max`),
          readNum(`${cgroupPath}/pids.max`),
        ]);
        appliedLimits = {
          ...appliedLimits,
          cpuMillicores: parseCpuMax(cpuRaw),
          memoryMaxBytes: memMaxR,
          memoryHighBytes: memHighR,
          memorySwapMaxBytes: swapR,
          pidsMax: pidsR,
        };
      };
      setTimeout(() => void readLimitsOnce(), 60);

      let throttledHalfway = false;
      let stoppedHalfway = false;
      const pollTimer = setInterval(() => {
        void (async () => {
          if (cgroupPath && (await exists(cgroupPath))) {
            await readLimitsOnce();
            const snap = await this.cgroups.readStats(cgroupPath);
            peakStats = mergePeakStats(peakStats, snap);
          }

          const elapsed = Date.now() - startedMs;
          if (req.template === 'dynamic_throttle_verify' && !throttledHalfway && elapsed >= Math.max(1500, (durationSec * 1000) / 2)) {
            throttledHalfway = true;
            const reduced = Math.max(100, Math.floor(req.cpuMillicores / 2));
            await this.cgroups.adjustAllocationCpuQuota({ cgroupPath, systemdUnit, cpuMillicores: reduced });
            dynamicThrottleAppliedMillicores = reduced;
            logs.push(`Dynamically throttled CPU quota mid-run to ${reduced} millicores`);
          }
          if (req.template === 'emergency_stop_verify' && !stoppedHalfway && elapsed >= 1500) {
            stoppedHalfway = true;
            emergencyTriggered = true;
            logs.push('Triggering emergency stop mid-run to verify termination & cleanup');
            await this.terminateExecution(req.allocationId, 'emergency_stop');
          }
        })();
      }, 250);

      const exitResult = await new Promise<{ code: number | null; signal: string | null }>((resolveExit) => {
        child!.once('close', (code, signal) => resolveExit({ code, signal }));
        child!.once('error', () => resolveExit({ code: 1, signal: null }));
      });
      clearTimeout(hardTimeout);
      clearInterval(pollTimer);
      exitCode = exitResult.code;
      exitSignal = exitResult.signal;

      if (cgroupPath && (await exists(cgroupPath))) {
        const finalSnap = await this.cgroups.readStats(cgroupPath);
        peakStats = mergePeakStats(peakStats, finalSnap);
      }
    } catch (err) {
      runError = err instanceof Error ? err.message : String(err);
    } finally {
      if (containerId) {
        await hostCmd(['docker', 'rm', '-f', containerId], 5_000).catch(() => undefined);
      }
      const cgCleanup = await this.cgroups.killAndRemoveAllocation({ cgroupPath, systemdUnit });
      const dirRemoved = await removeIsolatedWorkspace(tempDir);
      this.active.delete(req.allocationId);
      logs.push(`Cleanup: cgroupRemoved=${cgCleanup.killed}, remainingPids=${cgCleanup.remainingPids}, workspaceRemoved=${dirRemoved}`);

      finalCleanupStatus = cgCleanup.killed && dirRemoved ? 'verified' : 'partial';
    }

    const wallMs = Math.max(1, Date.now() - startedMs);
    const workerMeasurements = parseWorkerOutput(stdoutText);
    const effectiveCpuMillicores =
      peakStats?.cpuUsageUsec != null
        ? Math.round(((peakStats.cpuUsageUsec / 1000) / wallMs) * 1000)
        : null;

    const measurements: Record<string, unknown> = {
      wallDurationMs: wallMs,
      exitCode,
      exitSignal,
      effectiveCpuMillicores,
      cpuUsageUsec: peakStats?.cpuUsageUsec ?? null,
      cpuNrThrottled: peakStats?.cpuNrThrottled ?? null,
      cpuThrottledUsec: peakStats?.cpuThrottledUsec ?? null,
      memoryPeakBytes: peakStats?.memoryPeakBytes ?? null,
      memoryHighEvents: peakStats?.memoryHighEvents ?? 0,
      memoryMaxEvents: peakStats?.memoryMaxEvents ?? 0,
      memoryOomEvents: peakStats?.memoryOomEvents ?? 0,
      memoryOomKillEvents: peakStats?.memoryOomKillEvents ?? 0,
      pidsPeakOrLimit: appliedLimits.pidsMax ?? req.pidsLimit,
      ioReadBytes: peakStats?.ioReadBytes ?? null,
      ioWriteBytes: peakStats?.ioWriteBytes ?? null,
      dynamicThrottleAppliedMillicores,
      emergencyTriggered,
      ...workerMeasurements,
    };

    const evaluation = runError
      ? { passed: false, reason: runError }
      : evaluateDiagnosticPass({
          template: req.template,
          req,
          appliedLimits,
          measurements,
          cancelledBy: execRecord.cancelledBy,
          cleanupStatus: finalCleanupStatus,
          exitCode,
        });

    return {
      allocationId: req.allocationId,
      status:
        execRecord.cancelledBy === 'user'
          ? 'cancelled'
          : execRecord.cancelledBy === 'protection' || (execRecord.cancelledBy === 'emergency_stop' && req.template !== 'emergency_stop_verify')
            ? 'terminated'
            : evaluation.passed
              ? 'passed'
              : 'failed',
      cleanupStatus: finalCleanupStatus,
      cgroupPath,
      systemdUnit,
      containerId,
      tempDir,
      executionIdentity: execIdentity,
      appliedLimits,
      measurements,
      expectedBehavior,
      logs,
      errorMessage: evaluation.reason ?? (stderrText.trim() ? stderrText.trim().slice(0, 500) : null),
    };
  }
}

function mergePeakStats(prev: CgroupStatsSnapshot | null, curr: CgroupStatsSnapshot): CgroupStatsSnapshot {
  if (!prev) return curr;
  const maxOr = (a: number | null, b: number | null) =>
    a == null ? b : b == null ? a : Math.max(a, b);
  return {
    cpuUsageUsec: maxOr(prev.cpuUsageUsec, curr.cpuUsageUsec),
    cpuNrThrottled: maxOr(prev.cpuNrThrottled, curr.cpuNrThrottled),
    cpuThrottledUsec: maxOr(prev.cpuThrottledUsec, curr.cpuThrottledUsec),
    memoryCurrentBytes: maxOr(prev.memoryCurrentBytes, curr.memoryCurrentBytes),
    memoryPeakBytes: maxOr(prev.memoryPeakBytes, curr.memoryPeakBytes),
    memoryHighEvents: Math.max(prev.memoryHighEvents, curr.memoryHighEvents),
    memoryMaxEvents: Math.max(prev.memoryMaxEvents, curr.memoryMaxEvents),
    memoryOomEvents: Math.max(prev.memoryOomEvents, curr.memoryOomEvents),
    memoryOomKillEvents: Math.max(prev.memoryOomKillEvents, curr.memoryOomKillEvents),
    pidsCurrent: maxOr(prev.pidsCurrent, curr.pidsCurrent),
    ioReadBytes: maxOr(prev.ioReadBytes, curr.ioReadBytes),
    ioWriteBytes: maxOr(prev.ioWriteBytes, curr.ioWriteBytes),
  };
}

function parseWorkerOutput(stdout: string): Record<string, unknown> {
  const lines = stdout.trim().split('\n').reverse();
  for (const line of lines) {
    if (line.startsWith('SERVIX_RESULT:')) {
      try {
        return JSON.parse(line.slice('SERVIX_RESULT:'.length)) as Record<string, unknown>;
      } catch {
        return {};
      }
    }
  }
  return {};
}

function expectedBehaviorFor(req: DiagnosticRunRequest): string {
  switch (req.template) {
    case 'cpu_quota_verify':
      return `CPU usage stays bounded near ${req.cpuMillicores} millicores with kernel throttling active`;
    case 'memory_limit_verify':
      return `Memory allocation respects ${Math.round(req.memoryBytes / (1024 * 1024))} MiB limit (high-threshold throttling or cgroup OOM) and releases cleanly`;
    case 'disk_io_verify':
      return `Disk I/O test writes/reads inside isolated workspace and honors bandwidth limit where supported`;
    case 'pids_limit_verify':
      return `Process spawn test is blocked by pids.max (${req.pidsLimit}) without host impact`;
    case 'dynamic_throttle_verify':
      return `CPU quota dynamically drops mid-run to ${Math.max(100, Math.floor(req.cpuMillicores / 2))} millicores`;
    case 'emergency_stop_verify':
      return `Emergency stop terminates diagnostic processes and verifies zero leaked processes or temp files`;
    case 'cleanup_verify':
      return `Temporary workspace and managed cgroups are completely cleaned up`;
    default:
      return 'Bounded diagnostic execution';
  }
}

function evaluateDiagnosticPass(opts: {
  template: ComputeDiagnosticTemplate;
  req: DiagnosticRunRequest;
  appliedLimits: DiagnosticRunResult['appliedLimits'];
  measurements: Record<string, unknown>;
  cancelledBy: ActiveExecution['cancelledBy'];
  cleanupStatus: ComputeCleanupStatus;
  exitCode: number | null;
}): { passed: boolean; reason: string | null } {
  if (opts.cleanupStatus !== 'verified') {
    return { passed: false, reason: 'Cleanup verification was incomplete' };
  }
  const m = opts.measurements;
  switch (opts.template) {
    case 'cpu_quota_verify': {
      const measured = typeof m.effectiveCpuMillicores === 'number' ? m.effectiveCpuMillicores : null;
      // Allow +30% measurement tolerance for startup/teardown scheduling periods
      const ceiling = opts.req.cpuMillicores * 1.3 + 100;
      const ok = measured != null ? measured <= ceiling : opts.exitCode === 0;
      return { passed: ok, reason: ok ? null : `Measured CPU (${measured}m) exceeded quota ceiling (${Math.round(ceiling)}m)` };
    }
    case 'memory_limit_verify': {
      const oomOrHigh = Number(m.memoryOomKillEvents ?? 0) > 0 || Number(m.memoryHighEvents ?? 0) > 0 || Boolean(m.allocationCapped);
      const peakOk = typeof m.memoryPeakBytes === 'number' ? m.memoryPeakBytes <= opts.req.memoryBytes * 1.15 : true;
      const ok = oomOrHigh || (peakOk && opts.exitCode !== null);
      return { passed: ok, reason: ok ? null : 'Memory limit enforcement was not observed' };
    }
    case 'disk_io_verify': {
      const ok = opts.exitCode === 0;
      return { passed: ok, reason: ok ? null : `Disk I/O diagnostic exited with code ${opts.exitCode}` };
    }
    case 'pids_limit_verify': {
      const blocked = Number(m.spawnRejectedCount ?? 0) > 0 || Number(m.maxConcurrentSpawned ?? 0) <= opts.req.pidsLimit;
      return { passed: blocked, reason: blocked ? null : 'Process spawn was not bounded by pids.max' };
    }
    case 'dynamic_throttle_verify': {
      const ok = m.dynamicThrottleAppliedMillicores != null && opts.exitCode === 0;
      return { passed: ok, reason: ok ? null : 'Dynamic CPU throttling did not complete cleanly' };
    }
    case 'emergency_stop_verify': {
      const ok = opts.cancelledBy === 'emergency_stop' && Boolean(m.emergencyTriggered);
      return { passed: ok, reason: ok ? null : 'Emergency stop termination did not trigger' };
    }
    default:
      return { passed: opts.exitCode === 0, reason: opts.exitCode === 0 ? null : `Exited with code ${opts.exitCode}` };
  }
}

/**
 * Self-contained, strictly predefined worker script for bounded diagnostics.
 * Accepts no arbitrary user code.
 */
function buildPredefinedWorkerCode(
  template: ComputeDiagnosticTemplate,
  opts: { durationSec: number; memoryBytes: number; pidsLimit: number; storageBytes: number; tempDir: string },
): string {
  const safeTempDir = JSON.stringify(opts.tempDir);
  return `
import { spawn } from 'node:child_process';
import { openSync, readSync, writeSync, closeSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

async function waitGo() {
  if (process.env.SERVIX_WAIT_GO !== '1') return;
  await new Promise((resolve) => {
    process.stdin.setEncoding('utf8');
    let buf = '';
    process.stdin.on('data', (d) => {
      buf += d;
      if (buf.includes('GO')) resolve();
    });
    setTimeout(resolve, 2000);
  });
}

await waitGo();
const template = ${JSON.stringify(template)};
const durationMs = ${Math.min(60, opts.durationSec) * 1000};
const memoryTarget = ${opts.memoryBytes};
const pidsLimit = ${opts.pidsLimit};
const tempDir = ${safeTempDir};

if (template === 'cpu_quota_verify' || template === 'dynamic_throttle_verify' || template === 'emergency_stop_verify') {
  const end = Date.now() + durationMs;
  let iters = 0;
  while (Date.now() < end) {
    let x = 0;
    for (let i = 0; i < 500000; i++) x += Math.sqrt(i + 1);
    iters++;
    if (iters % 20 === 0) await new Promise((r) => setTimeout(r, 1));
  }
  console.log('SERVIX_RESULT:' + JSON.stringify({ iterations: iters }));
} else if (template === 'memory_limit_verify') {
  const chunks = [];
  let allocated = 0;
  let allocationCapped = false;
  const target = Math.floor(memoryTarget * 1.25);
  try {
    while (allocated < target) {
      const buf = Buffer.alloc(4 * 1024 * 1024, 0xab);
      chunks.push(buf);
      allocated += buf.length;
      await new Promise((r) => setTimeout(r, 30));
    }
  } catch {
    allocationCapped = true;
  }
  console.log('SERVIX_RESULT:' + JSON.stringify({ allocatedBytes: allocated, allocationCapped }));
} else if (template === 'disk_io_verify') {
  const file = join(tempDir, 'io-diag.bin');
  const writeBytes = Math.min(${opts.storageBytes}, 32 * 1024 * 1024);
  const block = Buffer.alloc(1024 * 1024, 0x5a);
  const t0 = Date.now();
  const fd = openSync(file, 'w+');
  let written = 0;
  while (written < writeBytes) {
    written += writeSync(fd, block);
  }
  const writeMs = Math.max(1, Date.now() - t0);
  const t1 = Date.now();
  let readTotal = 0;
  while (readTotal < written) {
    const n = readSync(fd, block, 0, block.length, readTotal);
    if (n <= 0) break;
    readTotal += n;
  }
  const readMs = Math.max(1, Date.now() - t1);
  closeSync(fd);
  unlinkSync(file);
  console.log('SERVIX_RESULT:' + JSON.stringify({
    writtenBytes: written,
    readBytes: readTotal,
    writeBpsMeasured: Math.round((written / writeMs) * 1000),
    readBpsMeasured: Math.round((readTotal / readMs) * 1000),
  }));
} else if (template === 'pids_limit_verify') {
  const attempt = Math.min(pidsLimit + 10, 128);
  const children = [];
  let rejected = 0;
  let spawned = 0;
  for (let i = 0; i < attempt; i++) {
    try {
      const c = spawn(process.execPath, ['-e', 'setTimeout(()=>{}, 800)'], { stdio: 'ignore' });
      c.on('error', () => { rejected++; });
      if (c.pid) {
        spawned++;
        children.push(c);
      }
    } catch {
      rejected++;
    }
  }
  await new Promise((r) => setTimeout(r, 950));
  for (const c of children) {
    try { c.kill('SIGKILL'); } catch {}
  }
  console.log('SERVIX_RESULT:' + JSON.stringify({ attempted: attempt, maxConcurrentSpawned: spawned, spawnRejectedCount: rejected }));
}
`;
}
