import { Inject, Injectable } from '@nestjs/common';
import type { ConnectPeerView } from '@servix/types';
import type { UpdateConnectPeerInput } from '@servix/validation';
import { currentContext, currentOrgId } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { badRequest, notFound } from '../../../core/errors/problem.js';
import { ConnectEventRecorder } from '../shared/connect-event-recorder.js';
import { toPeerView } from '../shared/connect-mapper.js';

@Injectable()
export class UpdatePeerCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly prisma: PrismaService,
    private readonly recorder: ConnectEventRecorder,
  ) {}

  async execute(id: string, input: UpdateConnectPeerInput): Promise<ConnectPeerView> {
    const orgId = currentOrgId();
    const actorUserId = currentContext().userId ?? null;
    const existing = await this.db.connectPeer.findFirst({ where: { id } });
    if (!existing) throw notFound('Connected server not found');

    const inbound = input.inboundPermissions ? [...new Set(input.inboundPermissions)] : undefined;
    const allowedUsers = input.allowedUserIds ? [...new Set(input.allowedUserIds)] : undefined;

    if (allowedUsers && allowedUsers.length > 0) {
      const validMembers = await this.db.member.findMany({
        where: { userId: { in: allowedUsers } },
        select: { userId: true },
      });
      if (validMembers.length !== allowedUsers.length) {
        throw badRequest('INVALID_USER_GRANT', 'One or more selected users do not belong to this organization');
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (allowedUsers !== undefined) {
        await tx.connectPeerGrant.deleteMany({ where: { peerId: existing.id } });
        if (allowedUsers.length > 0) {
          await tx.connectPeerGrant.createMany({
            data: allowedUsers.map((userId) => ({
              organizationId: orgId,
              peerId: existing.id,
              userId,
              grantedByUserId: actorUserId,
            })),
          });
        }
      }
      return tx.connectPeer.update({
        where: { id: existing.id },
        data: {
          ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
          ...(input.roleLabel !== undefined ? { roleLabel: input.roleLabel } : {}),
          ...(input.customRoleLabel !== undefined ? { customRoleLabel: input.customRoleLabel } : {}),
          ...(inbound !== undefined ? { inboundPermissions: inbound } : {}),
        },
        include: { grants: { select: { userId: true } } },
      });
    });

    if (inbound !== undefined || allowedUsers !== undefined) {
      const summaryParts: string[] = [];
      if (inbound !== undefined) summaryParts.push(`inbound scopes (${inbound.join(', ') || 'none'})`);
      if (allowedUsers !== undefined) summaryParts.push(`user grants (${allowedUsers.length})`);
      await this.recorder.record({
        orgId,
        peerId: updated.id,
        peerInstallationId: updated.peerInstallationId,
        peerName: updated.displayName,
        kind: 'permissions_updated',
        detail: `Updated ${summaryParts.join(' and ')}`,
        eventName: 'connect.peer_permissions_updated',
        eventPayload: {
          peerId: updated.id,
          peerInstallationId: updated.peerInstallationId,
          peerName: updated.displayName,
          inboundPermissions: updated.inboundPermissions,
        },
      });
    }

    return toPeerView(updated);
  }
}
