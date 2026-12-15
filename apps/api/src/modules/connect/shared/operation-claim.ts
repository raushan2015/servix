// Author: RAUSHAN KUMAR CHAUDHARY
import { createHash } from 'node:crypto';
import type { Prisma } from '@servix/database';
import type { PrismaService } from '../../../core/database/prisma.service.js';
import { conflict } from '../../../core/errors/problem.js';

function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_, item: unknown) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
    return Object.fromEntries(
      Object.entries(item).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    );
  });
}

/** A null return grants dispatch rights. Only a matching completed claim may be replayed. */
export async function claimOperation(
  prisma: PrismaService,
  claim: Prisma.ConnectOperationCreateManyInput,
  input: {
    params?: unknown;
    query?: unknown;
    body?: unknown;
    confirmation?: unknown;
    targetResource?: unknown;
  },
) {
  const { params, query, body, confirmation, targetResource } = input;
  const requestFingerprint = createHash('sha256')
    .update(canonicalJson({ params, query, body, confirmation, targetResource }))
    .digest('hex');
  const { organizationId, role, operationUuid } = claim;
  return prisma.$transaction(async (tx) => {
    const created = await tx.connectOperation.createMany({
      data: [{ ...claim, requestFingerprint }],
      skipDuplicates: true,
    });
    if (created.count === 1) return null;
    const existing = await tx.connectOperation.findUniqueOrThrow({
      where: { organizationId_role_operationUuid: { organizationId, role, operationUuid } },
    });
    if (
      existing.peerId !== claim.peerId ||
      existing.peerInstallationId !== claim.peerInstallationId ||
      existing.operationName !== claim.operationName ||
      existing.originUserId !== claim.originUserId ||
      existing.delegatedUserId !== (claim.delegatedUserId ?? null) ||
      existing.requestFingerprint !== requestFingerprint
    ) {
      throw conflict(
        'OPERATION_IDENTITY_MISMATCH',
        'This operation identifier cannot be reused for this request',
      );
    }
    if (existing.status === 'completed') return existing;
    if (existing.status === 'failed' && existing.idempotent && claim.idempotent) {
      const retry = await tx.connectOperation.updateMany({
        where: { id: existing.id, status: 'failed', updatedAt: existing.updatedAt },
        data: {
          status: claim.status,
          errorCode: null,
          errorMessage: null,
          startedAt: new Date(),
          completedAt: null,
        },
      });
      if (retry.count === 1) return null;
    } else if (!['running', 'accepted'].includes(existing.status)) {
      throw conflict(
        'OPERATION_OUTCOME_UNKNOWN',
        'Check the previous operation outcome before submitting a new operation',
      );
    }
    throw conflict('OPERATION_IN_PROGRESS', 'This remote operation is already executing');
  });
}
