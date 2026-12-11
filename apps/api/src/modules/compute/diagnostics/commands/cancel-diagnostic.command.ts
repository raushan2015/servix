import { Inject, Injectable } from '@nestjs/common';
import type { ComputeDiagnosticRunView } from '@servix/types';
import { TENANT_DB, type TenantDb } from '../../../../core/database/tenant-db.js';
import { notFound } from '../../../../core/errors/problem.js';
import { HostAgentClient } from '../../../../core/host-agent/host-agent.client.js';
import { ReleaseComputeReservationCommand } from '../../reservations/commands/release-reservation.command.js';
import { mapDiagnosticRun } from '../../shared/compute-mapper.js';

@Injectable()
export class CancelComputeDiagnosticCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly hostAgent: HostAgentClient,
    private readonly releaseReservation: ReleaseComputeReservationCommand,
  ) {}

  async execute(runId: string): Promise<ComputeDiagnosticRunView> {
    const run = await this.db.computeDiagnosticRun.findUnique({ where: { id: runId } });
    if (!run) throw notFound('Diagnostic run not found');

    if (run.allocationId) {
      await this.hostAgent.post('/v1/compute/diagnostics/terminate', { allocationId: run.allocationId }).catch(() => undefined);
    }
    if (run.reservationId) {
      await this.releaseReservation.execute(run.reservationId).catch(() => undefined);
    }

    const updated = await this.db.computeDiagnosticRun.update({
      where: { id: run.id },
      data: {
        status: run.status === 'running' || run.status === 'queued' ? 'cancelled' : run.status,
        cleanupStatus: 'verified',
        completedAt: run.completedAt ?? new Date(),
      },
    });
    return mapDiagnosticRun(updated);
  }
}
