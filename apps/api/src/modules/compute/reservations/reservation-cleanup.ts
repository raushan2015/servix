// Author: RAUSHAN KUMAR CHAUDHARY
import type { ComputeAllocation } from '@servix/database';
import type { PrismaService } from '../../../core/database/prisma.service.js';
import type { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { lockReservation } from './reservation-access.js';

export const activeAllocationStates = ['preparing', 'running', 'stopping', 'reconciling'];
export const releaseReason = 'Released while allocation active';

export function needsCleanup(allocation: ComputeAllocation | null): allocation is ComputeAllocation {
  return !!allocation && (activeAllocationStates.includes(allocation.state) || allocation.cleanupStatus !== 'verified');
}

export interface CleanupOutcome {
  status: 'verified' | 'partial' | 'failed';
  detail: string;
}

export async function terminateAllocation(host: HostAgentClient, allocation: ComputeAllocation): Promise<CleanupOutcome> {
  try {
    const endpoint = allocation.workloadCategory === 'diagnostic' ? 'diagnostics' : 'workloads';
    const proof = await host.post<Record<string, unknown>>(`/v1/compute/${endpoint}/terminate`, { allocationId: allocation.id });
    if (proof?.allocationId === allocation.id && proof.ok === true && proof.terminated === true &&
        proof.remainingPids === 0 && proof.cgroupRemoved === true && proof.workspaceRemoved === true && proof.containerRemoved === true) {
      return { status: 'verified', detail: 'Host confirmed process, cgroup, workspace and container removal' };
    }
    return { status: 'partial', detail: `Incomplete host cleanup proof: ${JSON.stringify(proof)?.slice(0, 1200)}` };
  } catch (error) {
    return { status: 'failed', detail: `Host termination failed: ${String(error).slice(0, 1200)}` };
  }
}

export async function finishCleanup(
  prisma: PrismaService, orgId: string, reservationId: string, allocationId: string, outcome: CleanupOutcome,
) {
  return prisma.$transaction(async (tx) => {
    const row = await lockReservation(tx, reservationId, orgId);
    if (!row || row.state !== 'reconciling' || row.allocation?.id !== allocationId) return { row, released: false };
    const now = new Date();
    const verified = outcome.status === 'verified';
    await tx.computeAllocation.update({
      where: { id: allocationId },
      data: {
        state: verified ? 'terminated' : 'reconciling', cleanupStatus: outcome.status, cleanupDetail: outcome.detail,
        endedAt: verified ? row.allocation.endedAt ?? now : row.allocation.endedAt,
        cleanedUpAt: verified ? now : null,
      },
    });
    const released = verified && row.revokedReason === releaseReason;
    const result = await tx.computeReservation.update({
      where: { id: reservationId },
      data: verified ? { state: released ? 'released' : 'expired', releasedAt: now } : { state: 'reconciling' },
      include: { allocation: true },
    });
    if (verified) {
      await tx.computeExecutionAttempt?.updateMany({
        where: {
          organizationId: orgId,
          allocationId,
          state: { in: ['preparing', 'running'] },
        },
        data: {
          state: 'preempted',
          cleanupStatus: 'verified',
          failureReason: row.revokedReason ?? outcome.detail,
          endedAt: now,
        },
      });
    }
    return { row: result, released };
  });
}
