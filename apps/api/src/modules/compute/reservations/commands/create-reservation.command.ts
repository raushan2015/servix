// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type {
  ComputeNodeHardwareInventory,
  ComputeProtectionState,
  ComputeReservationView,
  ComputeScheduleWindow,
} from '@servix/types';
import type { CreateComputeReservationInput } from '@servix/validation';
import { currentActor, currentOrgId } from '../../../../core/context/request-context.js';
import { PrismaService } from '../../../../core/database/prisma.service.js';
import { isCurrentGrant } from '../reservation-access.js';
import { conflict } from '../../../../core/errors/problem.js';
import { DomainEventBus } from '../../../../core/events/domain-event-bus.js';
import { calculateCapacityBreakdown } from '../../shared/compute-calculator.js';
import { EMPTY_ENFORCEMENT_STATUS, mapReservation } from '../../shared/compute-mapper.js';
import { ComputePolicyService } from '../../shared/compute-policy.service.js';

@Injectable()
export class CreateComputeReservationCommand {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policyService: ComputePolicyService,
    private readonly bus: DomainEventBus,
  ) {}

  async execute(opts: {
    orgId?: string;
    requestingInstallationId?: string;
    peerId?: string;
    selfOrigin?: boolean;
    input: CreateComputeReservationInput;
  }): Promise<ComputeReservationView> {
    const orgId = opts.orgId ?? currentOrgId();
    const actor = currentActor();
    const policyBase = await this.policyService.ensureLocalPolicy(orgId);
    const destinationInstallationId = policyBase.installationId;
    const requestingInstallationId = opts.requestingInstallationId ?? destinationInstallationId;

    // Ensure fresh local inventory/protection snapshot before locking
    await this.policyService.refreshLocalSnapshot(orgId).catch(() => undefined);

    const maxRetries = 5;
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        const result = await this.prisma.$transaction(
          async (tx) => {
            // Stop waiting well before the interactive transaction deadline.
            await tx.$executeRaw`SET LOCAL lock_timeout = '500ms'`;
            // Serialize destination admission against concurrent reservation requests
            await tx.$executeRaw`SELECT id FROM compute_contribution_policy WHERE "organizationId" = ${orgId} FOR UPDATE`;

            const existing = await tx.computeReservation.findUnique({
              where: {
                organizationId_destinationInstallationId_requestingInstallationId_idempotencyKey: {
                  organizationId: orgId,
                  destinationInstallationId,
                  requestingInstallationId,
                  idempotencyKey: opts.input.idempotencyKey,
                },
              },
              include: { allocation: true },
            });
            if (existing) {
              const input = opts.input;
              if (existing.workloadCategory !== input.workloadCategory || existing.runtime !== input.runtime ||
                  existing.cpuMillicores !== input.cpuMillicores || existing.memoryBytes !== BigInt(input.memoryBytes) ||
                  existing.storageBytes !== BigInt(input.storageBytes) || existing.pidsLimit !== input.pidsLimit ||
                  Number(existing.diskReadBps) !== (input.diskReadBps ?? 0) || Number(existing.diskWriteBps) !== (input.diskWriteBps ?? 0) ||
                  existing.gpuCount !== (input.gpuCount ?? 0) || existing.gpuMemoryBytes !== BigInt(input.gpuMemoryBytes ?? 0)) {
                throw conflict('RESERVATION_KEY_CONFLICT', 'Reservation key already used with different resource requirements');
              }
              return { reservation: existing, replayed: true, rejectedReason: existing.rejectionReason };
            }

            const policy = await tx.computeContributionPolicy.findUniqueOrThrow({ where: { organizationId: orgId } });
            const schedCfg = await tx.computeSchedulerConfig.findUnique({ where: { organizationId: orgId }, select: { resourceSharingEnabled: true, configRevision: true, maxInboundPerPeer: true } });
            const now = new Date();
            const expiresAt = new Date(now.getTime() + opts.input.leaseSeconds * 1000);

            const failReject = async (reason: string) => {
              const rejected = await tx.computeReservation.create({
                data: {
                  organizationId: orgId,
                  idempotencyKey: opts.input.idempotencyKey,
                  requestingInstallationId,
                  destinationInstallationId,
                  workloadCategory: opts.input.workloadCategory,
                  runtime: opts.input.runtime,
                  cpuMillicores: opts.input.cpuMillicores,
                  memoryBytes: BigInt(opts.input.memoryBytes),
                  storageBytes: BigInt(opts.input.storageBytes),
                  diskReadBps: opts.input.diskReadBps == null ? null : BigInt(opts.input.diskReadBps),
                  diskWriteBps: opts.input.diskWriteBps == null ? null : BigInt(opts.input.diskWriteBps),
                  pidsLimit: opts.input.pidsLimit,
                  policyRevision: policy.policyRevision,
                  state: 'rejected',
                  rejectionReason: reason,
                  expiresAt,
                },
                include: { allocation: true },
              });
              return { reservation: rejected, replayed: false, rejectedReason: reason };
            };

            const isSelfOrigin = opts.selfOrigin === true && requestingInstallationId === destinationInstallationId && opts.input.workloadCategory !== 'diagnostic';
            const masterSharingOn = Boolean(schedCfg?.resourceSharingEnabled);
            if (!isSelfOrigin && (!masterSharingOn || !policy.enabled || policy.mode === 'disabled')) {
              return failReject('CONTRIBUTION_DISABLED');
            }
            if (
              !isSelfOrigin &&
              opts.input.expectedConfigRevision != null &&
              schedCfg &&
              opts.input.expectedConfigRevision !== schedCfg.configRevision
            ) {
              return failReject('SHARING_REVISION_STALE');
            }
            if (policy.emergencyStopActive) {
              return failReject('EMERGENCY_STOP_ACTIVE');
            }
            if (!isSelfOrigin && !policy.allowedWorkloadCategories.includes(opts.input.workloadCategory)) {
              return failReject(`Workload category "${opts.input.workloadCategory}" is not allowed by policy`);
            }
            if (!isSelfOrigin && !policy.allowedRuntimes.includes(opts.input.runtime)) {
              return failReject(`Execution runtime "${opts.input.runtime}" is not allowed by policy`);
            }
            if (!isSelfOrigin && opts.input.pidsLimit > policy.maxPids) {
              return failReject(`Requested PID limit (${opts.input.pidsLimit}) exceeds policy maxPids (${policy.maxPids})`);
            }

            if (requestingInstallationId !== destinationInstallationId) {
              if (!opts.peerId) {
                return failReject('PEER_NOT_AUTHORIZED');
              }
              await tx.$executeRaw`SELECT id FROM compute_peer_grant WHERE "organizationId" = ${orgId} AND "peerId" = ${opts.peerId} FOR SHARE`;
              const grant = await tx.computePeerGrant.findUnique({ where: { peerId: opts.peerId, organizationId: orgId } });
              if (!isCurrentGrant(grant)) {
                return failReject('PEER_NOT_AUTHORIZED');
              }
              if (!grant.allowedWorkloadCategories.includes(opts.input.workloadCategory)) {
                return failReject('PEER_WORKLOAD_CATEGORY_DENIED');
              }
              if (!grant.allowedRuntimes.includes(opts.input.runtime)) {
                return failReject('PEER_RUNTIME_DENIED');
              }
              if (grant.maxCpuMillicores != null && opts.input.cpuMillicores > grant.maxCpuMillicores) {
                return failReject('PEER_CPU_GRANT_EXCEEDED');
              }
              if (grant.maxMemoryBytes != null && BigInt(opts.input.memoryBytes) > grant.maxMemoryBytes) {
                return failReject('PEER_MEMORY_GRANT_EXCEEDED');
              }
              if (grant.maxStorageBytes != null && BigInt(opts.input.storageBytes) > grant.maxStorageBytes) {
                return failReject('PEER_STORAGE_GRANT_EXCEEDED');
              }
            }

            const node = { organizationId_installationId: { organizationId: orgId, installationId: destinationInstallationId } };
            const invRow = await tx.computeNodeInventory.findUnique({ where: node, select: { inventory: true } });
            const snapRow = await tx.computeCapacitySnapshot.findUnique({ where: node, select: { protectionState: true } });
            const activeRows = await tx.computeReservation.findMany({
              where: { organizationId: orgId, destinationInstallationId, state: { in: ['accepted', 'active', 'reconciling'] } },
              select: {
                state: true, expiresAt: true, requestingInstallationId: true, allocatedGpuIndices: true,
                cpuMillicores: true, memoryBytes: true, storageBytes: true,
              },
            });

            if (!isSelfOrigin && schedCfg && requestingInstallationId !== destinationInstallationId) {
              const heldByPeer = activeRows.filter((row) => row.requestingInstallationId === requestingInstallationId &&
                (row.state !== 'accepted' || row.expiresAt > now));
              if (heldByPeer.length >= schedCfg.maxInboundPerPeer) return failReject('PEER_WORKLOAD_QUOTA_EXCEEDED');
            }

            let committedCpu = 0;
            let pendingCpu = 0;
            let committedMem = 0;
            let pendingMem = 0;
            let committedStorage = 0;
            let pendingStorage = 0;
            let activeCount = 0;
            const allocatedGpuSet = new Set<number>();

            for (const r of activeRows) {
              if (r.state === 'accepted' && r.expiresAt <= now) continue;
              for (const gIdx of r.allocatedGpuIndices ?? []) allocatedGpuSet.add(gIdx);
              activeCount++;
              if (r.state === 'active' || r.state === 'reconciling') {
                committedCpu += r.cpuMillicores;
                committedMem += Number(r.memoryBytes);
                committedStorage += Number(r.storageBytes);
              } else {
                pendingCpu += r.cpuMillicores;
                pendingMem += Number(r.memoryBytes);
                pendingStorage += Number(r.storageBytes);
              }
            }

            const enforcement = (policy.appliedEnforcementState as unknown as typeof EMPTY_ENFORCEMENT_STATUS | null) ?? EMPTY_ENFORCEMENT_STATUS;
            const protectionState = (snapRow?.protectionState as ComputeProtectionState | undefined) ?? 'normal';
            const inventory = (invRow?.inventory as unknown as ComputeNodeHardwareInventory | undefined) ?? null;

            const cap = calculateCapacityBreakdown({
              policy: {
                enabled: isSelfOrigin ? true : (policy.enabled && masterSharingOn),
                mode: isSelfOrigin ? 'fixed' : ((policy.mode as 'disabled' | 'fixed' | 'dynamic' | 'scheduled')),
                maxCpuMillicores: isSelfOrigin ? Math.max(opts.input.cpuMillicores, policy.maxCpuMillicores, 4000) : policy.maxCpuMillicores,
                maxMemoryBytes: isSelfOrigin ? Math.max(opts.input.memoryBytes, Number(policy.maxMemoryBytes), 1024 ** 3) : Number(policy.maxMemoryBytes),
                maxStorageBytes: isSelfOrigin ? Math.max(opts.input.storageBytes, Number(policy.maxStorageBytes), 512 * 1024 ** 2) : Number(policy.maxStorageBytes),
                minCpuHeadroomPct: isSelfOrigin ? 5 : policy.minCpuHeadroomPct,
                minAvailableMemoryBytes: isSelfOrigin ? 128 * 1024 * 1024 : Number(policy.minAvailableMemoryBytes),
                minFreeStorageBytes: isSelfOrigin ? 128 * 1024 * 1024 : Number(policy.minFreeStorageBytes),
                maxConcurrentWorkloads: isSelfOrigin ? Math.max(8, policy.maxConcurrentWorkloads) : policy.maxConcurrentWorkloads,
                approvedGpuIds: policy.approvedGpuIds,
                gpuEnabled: isSelfOrigin ? true : policy.gpuEnabled,
                maxGpuMemoryBytes: isSelfOrigin ? Math.max(opts.input.gpuMemoryBytes ?? 0, Number(policy.maxGpuMemoryBytes)) : Number(policy.maxGpuMemoryBytes),
                scheduleTimezone: policy.scheduleTimezone,
                scheduleWindows: (Array.isArray(policy.scheduleWindows) ? policy.scheduleWindows : []) as unknown as ComputeScheduleWindow[],
                emergencyStopActive: policy.emergencyStopActive,
                policyRevision: policy.policyRevision,
                lastAppliedRevision: isSelfOrigin ? policy.policyRevision : policy.lastAppliedRevision,
                enforcementVerified: isSelfOrigin ? true : enforcement.verified,
              },
              inventory,
              committed: {
                committedCpuMillicores: committedCpu,
                pendingCpuMillicores: pendingCpu,
                committedMemoryBytes: committedMem,
                pendingMemoryBytes: pendingMem,
                committedStorageBytes: committedStorage,
                pendingStorageBytes: pendingStorage,
                activeWorkloadsCount: activeCount,
                allocatedGpuIndices: [...allocatedGpuSet],
              },
              protectionState,
              now,
            });

            if (cap.reasonCodes.length > 0) {
              return failReject(cap.reasonCodes[0]!);
            }
            // A local queue item can wait without creating a rejected reservation
            // each tick. Impossible requests and unsupported limits still fail.
            if (isSelfOrigin && opts.input.workloadCategory !== 'service_replica' && inventory &&
                inventory.capabilities.cpuQuotaSupported && inventory.capabilities.memoryMaxSupported &&
                opts.input.cpuMillicores <= cap.effectiveCpuMillicores - cap.reservedCpuHeadroomMillicores &&
                opts.input.memoryBytes <= cap.totalMemoryBytes - cap.minAvailableMemoryReserveBytes &&
                opts.input.storageBytes <= cap.approvedStorageTotalBytes - cap.minFreeStorageReserveBytes &&
                (opts.input.cpuMillicores > cap.enforceableCpuMillicores || opts.input.memoryBytes > cap.enforceableMemoryBytes ||
                 opts.input.storageBytes > cap.eligibleStorageBytes)) {
              throw conflict('RESERVATION_REJECTED', 'LOCAL_CAPACITY_BUSY');
            }
            if (opts.input.cpuMillicores > cap.enforceableCpuMillicores) {
              return failReject(`INSUFFICIENT_CPU (requested=${opts.input.cpuMillicores}m, eligible=${cap.enforceableCpuMillicores}m)`);
            }
            if (opts.input.memoryBytes > cap.enforceableMemoryBytes) {
              return failReject(`INSUFFICIENT_MEMORY (requested=${opts.input.memoryBytes}, eligible=${cap.enforceableMemoryBytes})`);
            }
            if (opts.input.storageBytes > cap.eligibleStorageBytes) {
              return failReject(`INSUFFICIENT_STORAGE (requested=${opts.input.storageBytes}, eligible=${cap.eligibleStorageBytes})`);
            }

            const requestedGpus = opts.input.gpuCount ?? 0;
            const requestedGpuMem = opts.input.gpuMemoryBytes ?? 0;
            const chosenGpuIndices: number[] = [];
            if (requestedGpus > 0 || requestedGpuMem > 0) {
              return failReject('GPU_EXECUTION_UNSUPPORTED');
            }

            const accepted = await tx.computeReservation.create({
              data: {
                organizationId: orgId,
                idempotencyKey: opts.input.idempotencyKey,
                requestingInstallationId,
                destinationInstallationId,
                workloadCategory: opts.input.workloadCategory,
                runtime: opts.input.runtime,
                cpuMillicores: opts.input.cpuMillicores,
                memoryBytes: BigInt(opts.input.memoryBytes),
                storageBytes: BigInt(opts.input.storageBytes),
                diskReadBps: opts.input.diskReadBps == null ? null : BigInt(opts.input.diskReadBps),
                diskWriteBps: opts.input.diskWriteBps == null ? null : BigInt(opts.input.diskWriteBps),
                pidsLimit: opts.input.pidsLimit,
                gpuCount: chosenGpuIndices.length,
                gpuMemoryBytes: BigInt(requestedGpuMem),
                allocatedGpuIndices: chosenGpuIndices,
                policyRevision: policy.policyRevision,
                state: 'accepted',
                expiresAt,
              },
              include: { allocation: true },
            });
            return { reservation: accepted, replayed: false, rejectedReason: null };
          },
          { isolationLevel: 'Serializable' },
        );

        if (!result.replayed) {
          if (result.reservation.state === 'accepted') {
            this.bus.emit('compute.reservation_accepted', {
              orgId,
              actor,
              reservationId: result.reservation.id,
              requestingInstallationId,
              destinationInstallationId,
              cpuMillicores: result.reservation.cpuMillicores,
              memoryBytes: Number(result.reservation.memoryBytes),
              policyRevision: result.reservation.policyRevision,
            });
          } else {
            this.bus.emit('compute.reservation_rejected', {
              orgId,
              actor,
              requestingInstallationId,
              destinationInstallationId,
              reason: result.rejectedReason ?? 'REJECTED',
            });
          }
        }

        if (result.reservation.state === 'rejected') {
          throw conflict('RESERVATION_REJECTED', result.rejectedReason ?? 'Resource reservation rejected by destination policy');
        }

        return mapReservation(result.reservation);
      } catch (err) {
        const code = err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';
        const meta = (err as { meta?: { code?: string; driverAdapterError?: { cause?: { originalCode?: string } } } } | null)?.meta;
        const sqlState = meta?.driverAdapterError?.cause?.originalCode ?? meta?.code;
        // Only a confirmed rollback can be treated as a pre-admission refusal.
        const expired = code === 'P2028' && err instanceof Error && /expired transaction|transaction.*timed out/i.test(err.message);
        if (expired || code === '55P03' || (code === 'P2010' && sqlState === '55P03')) break;
        if (code === 'P2034' || code === '40001') {
          if (attempt + 1 === maxRetries) break;
          await new Promise((r) => setTimeout(r, 15 + attempt * 20));
          continue;
        }
        throw err;
      }
    }

    throw conflict('RESERVATION_CONTENTION', 'Concurrent reservation conflict; retry request');
  }
}
