// Author: RAUSHAN KUMAR CHAUDHARY
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { TenantDb } from '../../src/core/database/tenant-db.js';
import { ListComputeReservationsQuery } from '../../src/modules/compute/reservations/queries/list-reservations.query.js';

const now = new Date();
const ci = {
  id: 'lease', requestingInstallationId: 'prod', destinationInstallationId: 'prod',
  idempotencyKey: 'ci-example-project-' + randomUUID(), workloadCategory: 'batch', runtime: 'restricted_host',
  state: 'released', createdAt: now, updatedAt: now, expiresAt: now, releasedAt: now, allocation: null,
};
const dev = { peerInstallationId: 'dev', displayName: 'Build host', roleLabel: 'development', trustStatus: 'trusted' };

async function list(rows: object[], peers = [dev], attempts: object[] = []) {
  const db = {
    computeReservation: { findMany: async () => rows },
    connectIdentity: { findFirst: async () => ({ installationId: 'prod', displayName: 'Runner', roleLabel: 'production' }) },
    connectPeer: { findMany: async () => peers },
    computeExecutionAttempt: { findMany: async () => attempts },
    computeDiagnosticRun: { findMany: async () => [] },
  };
  return new ListComputeReservationsQuery(db as unknown as TenantDb).run();
}

describe('Compute allocation history', () => {
  it('identifies both CI formats without changing ownership or reporting a GitHub verdict', async () => {
    const rows = await list([ci, { ...ci, idempotencyKey: 'github-ci-' + randomUUID() }]);
    for (const r of rows) expect(r).toMatchObject({
      requestingInstallationId: 'prod', requestingServerName: 'Runner', destinationInstallationId: 'prod',
      route: { requesterRole: 'development', destinationRole: 'production', inferred: true },
      state: 'released', completion: 'reservation',
    });
  });

  it('keeps ordinary local work, setup VMs, ambiguous peers and untrusted peers local', async () => {
    const local = await list(['ci-example', 'github-ci-setup-' + randomUUID(), randomUUID()].map(idempotencyKey => ({ ...ci, idempotencyKey })));
    for (const row of local) {
      expect(row.route).toBeUndefined();
      expect(row.completion).toBeUndefined();
    }
    for (const peers of [[], [{ ...dev, trustStatus: 'revoked' }], [dev, { ...dev, peerInstallationId: 'other' }]]) {
      expect((await list([ci], peers))[0]?.route).toBeUndefined();
    }
  });

  it('never marks live, rejected, expired or revoked CI reservations completed', async () => {
    const rows = await list(['active', 'accepted', 'reconciling', 'rejected', 'expired', 'revoked'].map(state => ({ ...ci, state })));
    for (const row of rows) expect(row.completion).toBeUndefined();
  });

  it('uses recorded peer execution results even when cleanup terminated the container', async () => {
    const source = { ...ci, requestingInstallationId: 'dev', allocation: { startedAt: now, state: 'terminated', cleanupStatus: 'verified' } };
    const attempts = ['completed', 'failed', 'cancelled', 'preempted', 'outcome_unknown'].map(state => ({
      reservationId: state, state, outcomeCertainty: 'known', exitCode: 0,
    }));
    const rows = await list(attempts.map(a => ({ ...source, id: a.reservationId })), [dev], attempts);
    expect(rows[0]).toMatchObject({
      route: { requesterRole: 'development', destinationRole: 'production', inferred: false },
      requestingServerName: 'Build host', completion: 'job',
    });
    for (const row of rows.slice(1)) expect(row.completion).toBeUndefined();
  });
});
