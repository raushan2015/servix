// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import { CONNECT_ROLE_LABELS, type ComputeReservationView } from '@servix/types';
import { TENANT_DB, type TenantDb } from '../../../../core/database/tenant-db.js';
import { mapReservation } from '../../shared/compute-mapper.js';

// Both generations of the runner reserve locally. Exclude preflight VMs and ordinary batch work.
const ciKey = /^(?:ci-[A-Za-z0-9_.-]{1,64}|github-ci)-[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

function isCiLease(row: ComputeReservationView) {
  return row.requestingInstallationId === row.destinationInstallationId && !row.allocation &&
    row.workloadCategory === 'batch' && row.runtime === 'restricted_host' && ciKey.test(row.idempotencyKey);
}

@Injectable()
export class ListComputeReservationsQuery {
  constructor(@Inject(TENANT_DB) private readonly db: TenantDb) {}

  async run(limit = 50): Promise<ComputeReservationView[]> {
    const [rows, identity, peers] = await Promise.all([
      this.db.computeReservation.findMany({
        include: { allocation: true },
        orderBy: { createdAt: 'desc' },
        take: Math.min(200, Math.max(1, limit)),
      }),
      this.db.connectIdentity.findFirst({ select: { installationId: true, displayName: true, roleLabel: true } }),
      this.db.connectPeer.findMany({
        select: { peerInstallationId: true, displayName: true, roleLabel: true, trustStatus: true },
      }),
    ]);

    const names = new Map(peers.map((p) => [p.peerInstallationId, p.displayName]));
    const roles = new Map(peers.map((p) => [p.peerInstallationId, p.roleLabel]));
    if (identity) {
      names.set(identity.installationId, identity.displayName);
      roles.set(identity.installationId, identity.roleLabel);
    }
    const developers = peers.filter((p) => p.trustStatus === 'trusted' && p.roleLabel === 'development' &&
      p.peerInstallationId !== identity?.installationId);
    const views = rows.map((row) => mapReservation(row, names));

    // A release can also be a cancellation. Look up execution outcomes in bulk, including
    // attempts whose allocation was marked terminated during normal post-job cleanup.
    const ids = views.filter((r) => r.state === 'released' && !isCiLease(r)).map((r) => r.id);
    const [attempts, diagnostics] = ids.length ? await Promise.all([
      this.db.computeExecutionAttempt.findMany({
        where: { reservationId: { in: ids } },
        select: { reservationId: true, state: true, outcomeCertainty: true, exitCode: true },
        orderBy: { createdAt: 'asc' },
      }),
      this.db.computeDiagnosticRun.findMany({
        where: { reservationId: { in: ids } },
        select: { reservationId: true, status: true },
      }),
    ]) : [[], []];
    const outcomes = new Map<string, boolean>();
    for (const a of attempts) {
      if (a.reservationId) outcomes.set(a.reservationId,
        a.state === 'completed' && a.outcomeCertainty === 'known' && a.exitCode === 0);
    }
    for (const d of diagnostics) {
      if (d.reservationId) outcomes.set(d.reservationId, d.status === 'passed');
    }

    for (const r of views) {
      const ci = isCiLease(r);
      const destinationRole = CONNECT_ROLE_LABELS.find((role) => role === roles.get(r.destinationInstallationId));
      // This is the configured environment route, never a delegated peer identity.
      const inferred = ci && destinationRole === 'production' && identity?.installationId === r.destinationInstallationId &&
        developers.length === 1;
      const requesterRole = inferred ? 'development' : CONNECT_ROLE_LABELS.find((role) => role === roles.get(r.requestingInstallationId));
      if (requesterRole && destinationRole && requesterRole !== destinationRole &&
          requesterRole !== 'custom' && destinationRole !== 'custom') {
        r.route = { requesterRole, destinationRole, inferred };
      }

      if (r.state !== 'released' || !r.releasedAt) continue;
      if (ci && !r.revokedReason && !r.rejectionReason) r.completion = 'reservation';
      else if (outcomes.get(r.id) ?? (r.allocation?.state === 'completed')) r.completion = 'job';
    }
    return views;
  }
}
