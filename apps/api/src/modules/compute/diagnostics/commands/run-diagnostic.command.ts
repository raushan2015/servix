// Author: RAUSHAN KUMAR CHAUDHARY
import { lockReservation } from '../../reservations/reservation-access.js';
import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { ComputeCleanupStatus, ComputeDiagnosticRunView, ComputeDiagnosticTemplate } from '@servix/types';
import type { RunComputeDiagnosticInput } from '@servix/validation';
import { currentActor, currentOrgId } from '../../../../core/context/request-context.js';
import { PrismaService } from '../../../../core/database/prisma.service.js';
import { TENANT_DB, type TenantDb } from '../../../../core/database/tenant-db.js';
import { badRequest } from '../../../../core/errors/problem.js';
import { DomainEventBus } from '../../../../core/events/domain-event-bus.js';
import { HostAgentClient } from '../../../../core/host-agent/host-agent.client.js';
import { ConnectIdentityService } from '../../../connect/shared/connect-identity.service.js';
import { CreateComputeReservationCommand } from '../../reservations/commands/create-reservation.command.js';
import { ReleaseComputeReservationCommand } from '../../reservations/commands/release-reservation.command.js';
import { mapDiagnosticRun } from '../../shared/compute-mapper.js';
import { ComputePolicyService } from '../../shared/compute-policy.service.js';

interface HostDiagnosticResponse {
  allocationId: string;
  status: 'passed' | 'failed' | 'cancelled' | 'terminated';
  cleanupStatus: ComputeCleanupStatus;
  cgroupPath: string | null;
  systemdUnit: string | null;
  containerId: string | null;
  tempDir: string;
  executionIdentity: string;
  appliedLimits: Record<string, unknown>;
  measurements: Record<string, unknown>;
  expectedBehavior: string;
  logs: string[];
  errorMessage: string | null;
}

const TEMPLATE_DESCRIPTIONS: Record<ComputeDiagnosticTemplate, string> = {
  cpu_quota_verify: 'Verifies sustained CPU usage stays bounded by configured cgroup cpu.max quota',
  memory_limit_verify: 'Verifies memory high-threshold throttling, memory.max hard limit, and zero swap usage',
  disk_io_verify: 'Verifies isolated workspace read/write I/O and bandwidth throttling where supported',
  pids_limit_verify: 'Verifies pids.max blocks excess process creation without impacting the host',
  reservation_contention_verify: 'Verifies concurrent reservation requests cannot overallocate eligible capacity',
  dynamic_throttle_verify: 'Verifies live dynamic CPU quota reduction on an active cgroup workload',
  emergency_stop_verify: 'Verifies emergency stop terminates active diagnostic processes and cleans up resources',
  cleanup_verify: 'Verifies zero orphaned cgroups, processes, or temporary directories remain',
};

@Injectable()
export class RunComputeDiagnosticCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly prisma: PrismaService,
    private readonly identityService: ConnectIdentityService,
    private readonly policyService: ComputePolicyService,
    private readonly createReservation: CreateComputeReservationCommand,
    private readonly releaseReservation: ReleaseComputeReservationCommand,
    private readonly hostAgent: HostAgentClient,
    private readonly bus: DomainEventBus,
  ) {}

  async execute(input: RunComputeDiagnosticInput): Promise<ComputeDiagnosticRunView> {
    const orgId = currentOrgId();
    const actor = currentActor();
    const identity = await this.identityService.ensureIdentity(orgId);
    const policy = await this.policyService.ensureLocalPolicy(orgId);

    if (identity.roleLabel === 'production' && !input.confirmProductionExecution) {
      throw badRequest(
        'PRODUCTION_CONFIRMATION_REQUIRED',
        'Additional confirmation is required before running a diagnostic workload on a production-designated server',
      );
    }

    const description = TEMPLATE_DESCRIPTIONS[input.template];
    const run = await this.db.computeDiagnosticRun.create({
      data: {
        organizationId: orgId,
        template: input.template,
        description,
        destinationInstallationId: identity.installationId,
        runtime: input.runtime,
        requestedCpuMillicores: input.cpuMillicores,
        requestedMemoryBytes: BigInt(input.memoryBytes),
        requestedStorageBytes: BigInt(input.storageBytes),
        requestedDiskReadBps: input.diskReadBps == null ? null : BigInt(input.diskReadBps),
        requestedDiskWriteBps: input.diskWriteBps == null ? null : BigInt(input.diskWriteBps),
        requestedPidsLimit: input.pidsLimit,
        maxDurationSec: input.durationSec,
        status: 'running',
        expectedBehavior: description,
        cleanupStatus: 'pending',
        logs: [],
        initiatedByUserId: actor.id,
      },
    });

    this.bus.emit('compute.diagnostic_started', {
      orgId,
      actor,
      runId: run.id,
      template: input.template,
      destinationInstallationId: identity.installationId,
      runtime: input.runtime,
    });

    if (input.template === 'reservation_contention_verify') {
      return this.executeContentionDiagnostic(orgId, actor, run.id, identity.installationId, input);
    }

    // Reserve capacity atomically before launching diagnostic execution
    let reservationId: string | null = null;
    try {
      const reservation = await this.createReservation.execute({
        orgId,
        requestingInstallationId: identity.installationId,
        input: {
          idempotencyKey: `diag-${run.id}`,
          workloadCategory: 'diagnostic',
          runtime: input.runtime,
          cpuMillicores: input.cpuMillicores,
          memoryBytes: input.memoryBytes,
          storageBytes: input.storageBytes,
          diskReadBps: input.diskReadBps ?? null,
          diskWriteBps: input.diskWriteBps ?? null,
          pidsLimit: input.pidsLimit,
          gpuCount: 0,
          gpuMemoryBytes: 0,
          leaseSeconds: Math.max(30, input.durationSec + 30),
        },
      });
      reservationId = reservation.id;

      const alloc = await this.prisma.$transaction(async (tx) => {
        const held = await lockReservation(tx, reservation.id, orgId);
        if (held?.state !== 'accepted' || held.expiresAt <= new Date()) throw new Error('Diagnostic reservation is no longer active');
        const allocation = await tx.computeAllocation.create({
          data: {
            organizationId: orgId,
            reservationId: reservation.id,
            installationId: identity.installationId,
            runtime: input.runtime,
            workloadCategory: 'diagnostic',
            state: 'running',
            cleanupStatus: 'pending',
          },
        });

        await tx.computeReservation.update({
          where: { id: reservation.id },
          data: { state: 'active' },
        });

        await tx.computeDiagnosticRun.update({
          where: { id: run.id },
          data: { reservationId: reservation.id, allocationId: allocation.id },
        });

        return allocation;
      });

      const hostRes = await this.hostAgent.post<HostDiagnosticResponse>(
        '/v1/compute/diagnostics/run',
        {
          runId: run.id,
          allocationId: alloc.id,
          template: input.template,
          runtime: input.runtime,
          cpuMillicores: input.cpuMillicores,
          memoryBytes: input.memoryBytes,
          storageBytes: input.storageBytes,
          diskReadBps: input.diskReadBps ?? null,
          diskWriteBps: input.diskWriteBps ?? null,
          pidsLimit: input.pidsLimit,
          durationSec: input.durationSec,
          approvedStoragePaths: policy.approvedStoragePaths,
        },
        (input.durationSec + 20) * 1000,
      );

      const now = new Date();
      await this.prisma.computeAllocation.update({
        where: { id: alloc.id },
        data: {
          cgroupPath: hostRes.cgroupPath,
          systemdUnit: hostRes.systemdUnit,
          containerId: hostRes.containerId,
          tempDir: hostRes.tempDir,
          executionIdentity: hostRes.executionIdentity,
          appliedLimits: JSON.parse(JSON.stringify(hostRes.appliedLimits)),
          measuredUsage: JSON.parse(JSON.stringify(hostRes.measurements)),
          oomKillCount: Number(hostRes.measurements.memoryOomKillEvents ?? 0),
          state: hostRes.cleanupStatus === 'verified' ? 'cleaned' : 'reconciling',
          cleanupStatus: hostRes.cleanupStatus,
          endedAt: now,
          cleanedUpAt: hostRes.cleanupStatus === 'verified' ? now : null,
        },
      });

      const released = await this.releaseReservation.execute(reservationId);

      const finalRun = await this.prisma.computeDiagnosticRun.update({
        where: { id: run.id },
        data: {
          status: hostRes.status,
          expectedBehavior: hostRes.expectedBehavior,
          measurements: JSON.parse(JSON.stringify(hostRes.measurements)),
          cleanupStatus: released.allocation?.cleanupStatus ?? hostRes.cleanupStatus,
          logs: hostRes.logs,
          errorMessage: hostRes.errorMessage,
          completedAt: now,
        },
      });

      this.bus.emit('compute.diagnostic_completed', {
        orgId,
        actor,
        runId: finalRun.id,
        template: input.template,
        destinationInstallationId: identity.installationId,
        status: finalRun.status,
        cleanupStatus: finalRun.cleanupStatus,
      });

      return mapDiagnosticRun(finalRun, new Map([[identity.installationId, identity.displayName]]));
    } catch (err) {
      const released = reservationId ? await this.releaseReservation.execute(reservationId).catch(() => null) : null;
      const cleanupStatus = released?.allocation?.cleanupStatus ?? (reservationId && released?.state !== 'released' ? 'failed' : 'verified');
      const message = err instanceof Error ? err.message : String(err);
      const failedRun = await this.prisma.computeDiagnosticRun.update({
        where: { id: run.id },
        data: {
          status: 'failed',
          cleanupStatus,
          errorMessage: message,
          logs: [`Diagnostic aborted: ${message}`],
          completedAt: new Date(),
        },
      });

      this.bus.emit('compute.diagnostic_completed', {
        orgId,
        actor,
        runId: failedRun.id,
        template: input.template,
        destinationInstallationId: identity.installationId,
        status: 'failed',
        cleanupStatus,
      });

      return mapDiagnosticRun(failedRun, new Map([[identity.installationId, identity.displayName]]));
    }
  }

  private async executeContentionDiagnostic(
    orgId: string,
    actor: ReturnType<typeof currentActor>,
    runId: string,
    installationId: string,
    input: RunComputeDiagnosticInput,
  ): Promise<ComputeDiagnosticRunView> {
    const adv = await this.policyService.refreshLocalSnapshot(orgId);
    const eligibleCpu = adv.capacity.enforceableCpuMillicores;
    const reqCpu = eligibleCpu > 0 ? Math.max(100, Math.ceil(eligibleCpu * 0.6)) : input.cpuMillicores;
    const reqMem = Math.min(input.memoryBytes, Math.max(32 * 1024 * 1024, Math.floor(adv.capacity.enforceableMemoryBytes * 0.4)));

    const makeReq = (tag: string) =>
      this.createReservation.execute({
        orgId,
        requestingInstallationId: installationId,
        input: {
          idempotencyKey: `contention-${runId}-${tag}-${randomUUID().slice(0, 6)}`,
          workloadCategory: 'diagnostic',
          runtime: input.runtime,
          cpuMillicores: reqCpu,
          memoryBytes: reqMem,
          storageBytes: 0,
          pidsLimit: input.pidsLimit,
          gpuCount: 0,
          gpuMemoryBytes: 0,
          leaseSeconds: 60,
        },
      });

    const results = await Promise.allSettled([makeReq('a'), makeReq('b')]);
    const accepted = results.filter((r): r is PromiseFulfilledResult<Awaited<ReturnType<typeof makeReq>>> => r.status === 'fulfilled');
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');

    const releases = await Promise.allSettled(accepted.map((r) => this.releaseReservation.execute(r.value.id)));
    const released = releases.filter((r) => r.status === 'fulfilled' && r.value.state === 'released').length;

    const passed = released === accepted.length && accepted.length <= 1 && (eligibleCpu === 0 || (accepted.length === 1 && rejected.length === 1));
    const logs = [
      `Eligible CPU before contention: ${eligibleCpu}m; two simultaneous requests of ${reqCpu}m each`,
      `Accepted: ${accepted.length}, Rejected: ${rejected.length}`,
      `Released ${released} accepted reservation(s)`,
    ];

    const finalRun = await this.prisma.computeDiagnosticRun.update({
      where: { id: runId },
      data: {
        status: passed ? 'passed' : 'failed',
        cleanupStatus: released === accepted.length ? 'verified' : 'failed',
        measurements: {
          eligibleCpuBeforeMillicores: eligibleCpu,
          concurrentRequestCpuMillicores: reqCpu,
          acceptedCount: accepted.length,
          rejectedCount: rejected.length,
        },
        logs,
        errorMessage: passed ? null : 'Contention verification did not observe expected admission split',
        completedAt: new Date(),
      },
    });

    this.bus.emit('compute.diagnostic_completed', {
      orgId,
      actor,
      runId: finalRun.id,
      template: input.template,
      destinationInstallationId: installationId,
      status: finalRun.status,
      cleanupStatus: finalRun.cleanupStatus,
    });

    return mapDiagnosticRun(finalRun);
  }
}
