// Author: RAUSHAN KUMAR CHAUDHARY
import { spawn, type ChildProcess } from 'node:child_process';
import { access, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type {
  ComputeCleanupStatus,
  ComputeDiagnosticTemplate,
  ComputeExecutionRuntime,
} from '@servix/types';
import { env } from '../../env.js';
import { read, readNum } from '../../fs-util.js';
import { allocationKey, pathAbsent } from '../isolation/workspace.js';
import { containerCgroup, discoverContainers, inspectContainer, removeContainer } from '../runtime/docker-inspect.js';
import { WorkloadLaunchFence, unverified, type CleanupVerificationResult, type ManagedWorkloadExecutor, type WorkloadStopReason } from '../runtime/registry.js';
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
export class ComputeDiagnosticExecutor implements ManagedWorkloadExecutor {
  private readonly launchFence = new WorkloadLaunchFence();
  fence(ids: string[]) { this.launchFence.add(ids); }
  readonly runtimeKind = 'diagnostic';
  private readonly pending = new Map<string, { run: Promise<DiagnosticRunResult>; reason?: WorkloadStopReason }>();
  private readonly proofs = new Map<string, CleanupVerificationResult>();
  private readonly active = new Map<string, ActiveExecution>();

  constructor(private readonly cgroups: ComputeCgroupManager) {}

  activeCount(): number {
    return new Set([...this.active.keys(), ...this.pending.keys()]).size;
  }

  listActive() {
    return [...new Set([...this.active.keys(), ...this.pending.keys()])].map(allocationId => ({ allocationId }));
  }

  private async cleanup(exec: ActiveExecution): Promise<CleanupVerificationResult> {
    try {
      if (exec.child && exec.child.exitCode === null && exec.child.signalCode === null) exec.child.kill('SIGKILL');
      let containerRemoved = true;
      if (exec.containerId) {
        const info = await inspectContainer(exec.containerId, exec.allocationId);
        if (info) exec.cgroupPath = containerCgroup(info, this.cgroups);
        containerRemoved = await removeContainer(exec.containerId, exec.allocationId);
      }
      const cg = await this.cgroups.killAndRemoveAllocation(exec);
      const cgroupRemoved = !exec.cgroupPath || await pathAbsent(exec.cgroupPath);
      const terminated = cg.killed && (!exec.child?.pid || exec.child.exitCode !== null || exec.child.signalCode !== null);
      const workspaceRemoved = terminated && containerRemoved && await removeIsolatedWorkspace(exec.tempDir);
      const ok = terminated && !cg.remainingPids && cgroupRemoved && workspaceRemoved && containerRemoved;
      return { allocationId: exec.allocationId, ok, terminated, remainingPids: cg.remainingPids,
        cgroupRemoved, workspaceRemoved, containerRemoved, error: ok ? null : 'Diagnostic cleanup incomplete' };
    } catch (e) { return unverified(exec.allocationId, String(e)); }
  }

  async terminateExecution(id: string, reason: WorkloadStopReason): Promise<CleanupVerificationResult> {
    allocationKey(id);
    this.fence([id]);
    const pending = this.pending.get(id);
    if (pending) pending.reason = reason;
    const exec = this.active.get(id);
    if (exec) {
      exec.cancelledBy = reason;
      exec.child?.kill('SIGKILL');
      if (exec.systemdUnit || exec.cgroupPath) {
        try { await this.cgroups.killAndRemoveAllocation(exec); }
        catch (error) { return unverified(id, String(error)); }
      }
    }
    if (pending) await pending.run.catch(() => undefined);
    const residual = this.active.get(id);
    if (residual) {
      const proof = await this.cleanup(residual);
      this.proofs.set(id, proof);
      if (proof.ok) this.active.delete(id);
      return proof;
    }
    return this.proofs.get(id) ?? unverified(id, 'No diagnostic cleanup evidence; reconcile host inventory');
  }

  async terminateAll(reason: WorkloadStopReason): Promise<number> {
    const results = await Promise.all(this.listActive().map(item => this.terminateExecution(item.allocationId, reason)));
    return results.filter(result => result.ok).length;
  }

  async reconcile(roots: string[]) {
    const results: CleanupVerificationResult[] = [];
    for (const { id, info } of await discoverContainers('servix-compute-diag-', this.cgroups)) {
      if (this.pending.has(id) || this.active.has(id)) continue;
      const dir = info.Mounts.find(m => m.Destination === '/workspace' && m.Type === 'bind')?.Source;
      if (!dir || !roots.some(root => join(root, 'workspaces', 'alloc-' + id) === dir)) {
        results.push(unverified(id, 'Diagnostic workspace is outside known approved roots'));
        continue;
      }
      const exec: ActiveExecution = { allocationId: id, runId: id, runtime: 'docker', containerId: info.Id,
        cgroupPath: containerCgroup(info, this.cgroups), tempDir: dir, systemdUnit: null, child: null, cancelledBy: 'protection' };
      this.active.set(id, exec);
      results.push(await this.terminateExecution(id, 'protection'));
    }
    return results;
  }

  runDiagnostic(req: DiagnosticRunRequest): Promise<DiagnosticRunResult> {
    const id = allocationKey(req.allocationId);
    if (this.launchFence.has(id) || this.active.has(id) || this.pending.has(id) || this.proofs.has(id)) throw new Error('Allocation already used');
    const run = this.execute(req).finally(() => this.pending.delete(id));
    this.pending.set(id, { run });
    return run;
  }

  private assertRunning(id: string) {
    if (this.pending.get(id)?.reason) throw new Error('Diagnostic terminated before launch');
  }

  private async execute(req: DiagnosticRunRequest): Promise<DiagnosticRunResult> {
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
      this.proofs.set(req.allocationId, { ok: passed, allocationId: req.allocationId, terminated: true, remainingPids: 0,
        cgroupRemoved: passed, workspaceRemoved: removed, containerRemoved: true });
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
      this.assertRunning(req.allocationId);
      const workerCode = buildPredefinedWorkerCode(req.template, {
        durationSec,
        memoryBytes: memMax,
        pidsLimit,
        storageBytes: req.storageBytes,
        tempDir: req.runtime === 'docker' ? '/workspace' : '.',
      });

      // Execute only the fixed worker. A root-written script in a worker-owned
      // directory is unsafe and may be unreadable under a restrictive umask.
      const workerArgs = ['--input-type=module', '--v8-pool-size=1', '-e', workerCode];
      if (req.runtime === 'docker') {
        const cname = `servix-compute-diag-${req.allocationId}`;
        containerId = cname;
        execRecord.containerId = cname;
        const dockerArgs = [
          '--host', 'unix://' + env.dockerSocket,
          'run',
          '--pull=never',
          '--name',
          cname,
          '--label',
          `servix.compute.allocation=${req.allocationId}`,
          '--cgroup-parent',
          caps.dockerCgroupDriver === 'systemd' ? this.cgroups.systemdSliceName : this.cgroups.cgroupfsBaseDir.slice('/sys/fs/cgroup'.length),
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
          ...workerArgs,
        ];
        logs.push(`Starting hardened Docker diagnostic container ${cname}`);
        this.assertRunning(req.allocationId);
        child = spawn('docker', dockerArgs, {
          stdio: ['ignore', 'pipe', 'pipe'],
          env: { PATH: process.env.PATH ?? '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin' },
        });
        appliedLimits.diskReadBps = null;
        appliedLimits.diskWriteBps = null;
      } else if (caps.cgroupHierarchy === 'systemd_slice') {
        systemdUnit = `servix-compute-${req.allocationId}.scope`;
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

        logs.push(`Starting systemd transient scope ${systemdUnit} under ${this.cgroups.systemdSliceName}`);
        this.assertRunning(req.allocationId);
        child = spawn(
          'systemd-run',
          [...sdProps, '--', process.execPath, ...workerArgs],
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

        logs.push(`Starting cgroupfs v2 isolated process in ${cgroupPath}`);
        this.assertRunning(req.allocationId);
        child = spawn(process.execPath, workerArgs, {
          cwd: tempDir,
          uid: isRoot ? 65534 : undefined,
          gid: isRoot ? 65534 : undefined,
          stdio: ['pipe', 'pipe', 'pipe'],
          env: { PATH: '/usr/local/bin:/usr/bin:/bin', HOME: tempDir, SERVIX_WAIT_GO: '1' },
        });
        execRecord.child = child;
        if (child.pid) {
          await writeFile(`${cgroupPath}/cgroup.procs`, `${child.pid}\n`);
          this.assertRunning(req.allocationId);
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
      let sampling: Promise<void> | undefined;
      let throttledHalfway = false;
      let stoppedHalfway = false;
      const pollTimer = setInterval(() => {
        if (sampling || runError) return;
        sampling = (async () => {
          if (containerId && !cgroupPath) {
            const info = await inspectContainer(containerId, req.allocationId);
            if (!info?.State.Running) return;
            cgroupPath = containerCgroup(info, this.cgroups);
            execRecord.cgroupPath = cgroupPath;
          }
          if (cgroupPath && (await exists(cgroupPath))) {
            await readLimitsOnce();
            const snap = await this.cgroups.readStats(cgroupPath);
            peakStats = mergePeakStats(peakStats, snap);
          }

          const elapsed = Date.now() - startedMs;
          if (req.template === 'dynamic_throttle_verify' && !throttledHalfway && elapsed >= Math.max(1500, (durationSec * 1000) / 2)) {
            throttledHalfway = true;
            const reduced = Math.max(100, Math.floor(req.cpuMillicores / 2));
            const actual = await this.cgroups.adjustAllocationCpuQuota({ cgroupPath, systemdUnit, cpuMillicores: reduced });
            if (actual !== reduced) throw new Error('Cannot confirm the reduced CPU quota');
            dynamicThrottleAppliedMillicores = actual;
            logs.push(`Dynamically throttled CPU quota mid-run to ${reduced} millicores`);
          }
          if (req.template === 'emergency_stop_verify' && !stoppedHalfway && elapsed >= 1500) {
            stoppedHalfway = true;
            emergencyTriggered = true;
            logs.push('Triggering emergency stop mid-run to verify termination & cleanup');
            // Termination itself waits on this run, so do not await it inside sampling.
            void this.terminateExecution(req.allocationId, 'emergency_stop').catch(() => { emergencyTriggered = false; });
          }
        })().catch((err: unknown) => {
          runError = err instanceof Error ? err.message : String(err);
        }).finally(() => { sampling = undefined; });
      }, 250);

      const exitResult = await new Promise<{ code: number | null; signal: string | null }>((resolveExit) => {
        child!.once('close', (code, signal) => resolveExit({ code, signal }));
        child!.once('error', () => resolveExit({ code: 1, signal: null }));
      });
      clearTimeout(hardTimeout);
      clearInterval(pollTimer);
      await sampling;
      exitCode = exitResult.code;
      exitSignal = exitResult.signal;

      if (cgroupPath && (await exists(cgroupPath))) {
        const finalSnap = await this.cgroups.readStats(cgroupPath);
        peakStats = mergePeakStats(peakStats, finalSnap);
      }
    } catch (err) {
      runError = err instanceof Error ? err.message : String(err);
    } finally {
      const proof = await this.cleanup(execRecord);
      this.proofs.set(req.allocationId, proof);
      if (this.proofs.size > 4096) this.proofs.delete(this.proofs.keys().next().value!);
      if (proof.ok) this.active.delete(req.allocationId);
      logs.push(`Cleanup: cgroupRemoved=${proof.cgroupRemoved}, remainingPids=${proof.remainingPids}, workspaceRemoved=${proof.workspaceRemoved}`);
      finalCleanupStatus = proof.ok ? 'verified' : 'partial';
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
      pidsPeakOrLimit: appliedLimits.pidsMax,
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
      // systemd-run announces a successful scope on stderr too.
      errorMessage: evaluation.passed ? null : evaluation.reason ?? (stderrText.trim().slice(0, 500) || null),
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
      if (opts.exitCode !== 0 || opts.appliedLimits.cpuMillicores !== opts.req.cpuMillicores || !(Number(m.iterations) > 0) || measured == null || measured <= 0) {
        return { passed: false, reason: 'CPU worker or usage measurement unavailable' };
      }
      const ok = measured <= ceiling;
      return { passed: ok, reason: ok ? null : `Measured CPU (${measured}m) exceeded quota ceiling (${Math.round(ceiling)}m)` };
    }
    case 'memory_limit_verify': {
      const oomOrHigh = Number(m.memoryOomKillEvents ?? 0) > 0 || Number(m.memoryHighEvents ?? 0) > 0 || Boolean(m.allocationCapped);
      const peakOk = typeof m.memoryPeakBytes === 'number' ? m.memoryPeakBytes <= opts.req.memoryBytes * 1.15 : true;
      const ok = oomOrHigh && peakOk && (opts.exitCode === 0 || Number(m.memoryOomKillEvents) > 0 || opts.exitCode === 137 || m.exitSignal === 'SIGKILL');
      return { passed: ok, reason: ok ? null : 'Memory limit enforcement was not observed' };
    }
    case 'disk_io_verify': {
      const ok = opts.exitCode === 0 && m.writtenBytes === Math.min(opts.req.storageBytes, 32 * 1024 ** 2) && m.readBytes === m.writtenBytes;
      return { passed: ok, reason: ok ? null : `Disk I/O diagnostic exited with code ${opts.exitCode}` };
    }
    case 'pids_limit_verify': {
      const blocked = opts.exitCode === 0 && Number(m.spawnRejectedCount) > 0 &&
        Number(m.maxConcurrentSpawned) <= opts.req.pidsLimit && opts.appliedLimits.pidsMax === opts.req.pidsLimit;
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
    process.stdin.on('end', () => { if (!buf.includes('GO')) process.exit(1); });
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
  const fd = openSync(file, 'wx+');
  let written = 0;
  while (written < writeBytes) {
    written += writeSync(fd, block, 0, Math.min(block.length, writeBytes - written));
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
      const c = spawn('/bin/sleep', ['0.8'], { stdio: 'ignore' });
      c.on('error', (err) => { if (err.code === 'EAGAIN') rejected++; });
      if (c.pid) {
        spawned++;
        children.push(c);
      }
    } catch (err) {
      if (err.code === 'EAGAIN') rejected++;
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
