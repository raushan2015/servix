// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import { CONNECT_WRITE_OR_STREAM_SCOPES, deriveAccessLevel, type ConnectPeerView } from '@servix/types';
import type { UpdateConnectPeerInput } from '@servix/validation';
import { currentContext, currentOrgId } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { badRequest, notFound } from '../../../core/errors/problem.js';
import { ConnectEventRecorder } from '../shared/connect-event-recorder.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';
import { toPeerView } from '../shared/connect-mapper.js';
import { PeerClientService } from '../shared/peer-client.service.js';
import { PeerStreamRegistryService } from '../streaming/peer-stream-registry.service.js';

const WRITE_SCOPE_SET = new Set<string>(CONNECT_WRITE_OR_STREAM_SCOPES);

@Injectable()
export class UpdatePeerCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly prisma: PrismaService,
    private readonly identityService: ConnectIdentityService,
    private readonly peerClient: PeerClientService,
    private readonly streamRegistry: PeerStreamRegistryService,
    private readonly recorder: ConnectEventRecorder,
  ) {}

  async execute(id: string, input: UpdateConnectPeerInput): Promise<ConnectPeerView> {
    const orgId = currentOrgId();
    const actorUserId = currentContext().userId ?? null;
    const existing = await this.db.connectPeer.findFirst({ where: { id } });
    if (!existing) throw notFound('Connected server not found');

    const inbound = input.inboundPermissions ? [...new Set(input.inboundPermissions)] : undefined;
    const allowedUsers = input.allowedUserIds ? [...new Set(input.allowedUserIds)] : undefined;
    const nextDelegatedUserId = input.delegatedUserId !== undefined ? input.delegatedUserId : existing.delegatedUserId;
    const nextInbound = inbound ?? existing.inboundPermissions;

    if (nextInbound.some((s) => WRITE_SCOPE_SET.has(s)) && !nextDelegatedUserId) {
      throw badRequest(
        'DELEGATED_USER_REQUIRED',
        'Administrative or streaming scopes require a delegated local user account on this server.',
      );
    }

    if (input.delegatedUserId) {
      const m = await this.db.member.findFirst({ where: { userId: input.delegatedUserId }, select: { userId: true } });
      if (!m) {
        throw badRequest('INVALID_DELEGATED_USER', 'Selected delegated user does not belong to this organization');
      }
    }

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
          ...(input.delegatedUserId !== undefined ? { delegatedUserId: input.delegatedUserId } : {}),
        },
        include: {
          grants: { select: { userId: true } },
          delegatedUser: { select: { id: true, email: true, name: true } },
        },
      });
    });

    // Immediately terminate active sessions whose required permissions were removed or when delegation changed.
    if (input.delegatedUserId !== undefined && input.delegatedUserId !== existing.delegatedUserId) {
      this.streamRegistry.terminateByPeer(existing.id);
    } else if (inbound !== undefined) {
      const nextSet = new Set<string>(inbound);
      const removed = existing.inboundPermissions.filter((s) => !nextSet.has(s));
      if (removed.length > 0) {
        this.streamRegistry.terminateByPeer(existing.id, removed);
      }
    }

    if (inbound !== undefined || allowedUsers !== undefined || input.delegatedUserId !== undefined) {
      const summaryParts: string[] = [];
      if (inbound !== undefined) summaryParts.push(`inbound scopes (${inbound.join(', ') || 'none'})`);
      if (input.delegatedUserId !== undefined) {
        summaryParts.push(`delegated user (${input.delegatedUserId ?? 'cleared'})`);
      }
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

    // Best-effort instant permission sync so the remote peer reflects downgrades without waiting for next heartbeat.
    if (inbound !== undefined && updated.trustStatus === 'trusted' && updated.peerSecretSealed) {
      const identity = await this.identityService.ensureIdentity(orgId);
      await this.peerClient
        .callTrustedPeer({
          identity,
          peer: updated,
          method: 'POST',
          path: '/api/v1/connect/peer/permissions-sync',
          body: {
            grantedScopes: updated.inboundPermissions,
            accessLevel: deriveAccessLevel(updated.inboundPermissions),
          },
          timeoutMs: 3_500,
        })
        .catch(() => undefined);
    }

    return toPeerView(updated);
  }
}
