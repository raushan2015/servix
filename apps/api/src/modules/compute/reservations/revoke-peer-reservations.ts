// Author: RAUSHAN KUMAR CHAUDHARY
import type { Prisma } from '@servix/database';

// Serialize with admission and renewal. Active resources remain charged until
// the periodic reconciler obtains a cleanup proof, including across restarts.
export async function revokePeerReservations(
  tx: Pick<Prisma.TransactionClient, '$executeRaw'>, orgId: string, installationId: string,
) {
  await tx.$executeRaw`
    UPDATE compute_reservation
    SET state = CASE WHEN state = 'active' THEN 'reconciling' ELSE 'revoked' END,
        "revokedReason" = 'Peer compute authorization revoked',
        "releasedAt" = CASE WHEN state = 'active' THEN NULL ELSE CURRENT_TIMESTAMP END,
        "updatedAt" = CURRENT_TIMESTAMP
    WHERE "organizationId" = ${orgId} AND "requestingInstallationId" = ${installationId}
      AND "destinationInstallationId" <> ${installationId}
      AND state IN ('requested', 'accepted', 'active')`;
}
