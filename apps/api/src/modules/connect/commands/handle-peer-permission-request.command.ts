// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ConnectPermissionRequestView } from '@servix/types';
import type { PeerPermissionRequestFrameInput } from '@servix/validation';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { conflict } from '../../../core/errors/problem.js';
import { ConnectEventRecorder } from '../shared/connect-event-recorder.js';
import { toPermissionRequestView } from '../shared/connect-mapper.js';
import type { AuthenticatedPeerContext } from '../shared/peer-auth.guard.js';

@Injectable()
export class HandlePeerPermissionRequestCommand {
  constructor(
    private readonly prisma: PrismaService,
    private readonly recorder: ConnectEventRecorder,
  ) {}

  async execute(
    ctx: AuthenticatedPeerContext,
    input: PeerPermissionRequestFrameInput,
  ): Promise<ConnectPermissionRequestView> {
    const existing = await this.prisma.connectPermissionRequest.findFirst({
      where: {
        organizationId: ctx.identity.organizationId,
        peerId: ctx.peer.id,
        direction: 'incoming',
        remoteRequestId: input.remoteRequestId,
      },
      include: { peer: { select: { peerInstallationId: true, displayName: true } } },
    });
    if (existing) {
      return toPermissionRequestView(existing);
    }

    const otherPending = await this.prisma.connectPermissionRequest.findFirst({
      where: {
        organizationId: ctx.identity.organizationId,
        peerId: ctx.peer.id,
        direction: 'incoming',
        status: 'pending_approval',
        expiresAt: { gt: new Date() },
      },
      select: { id: true },
    });
    if (otherPending) {
      throw conflict(
        'PERMISSION_REQUEST_PENDING',
        'A permission upgrade request from this peer is already pending approval',
      );
    }

    const expiresAt = new Date(input.expiresAt);
    const created = await this.prisma.connectPermissionRequest.create({
      data: {
        organizationId: ctx.identity.organizationId,
        peerId: ctx.peer.id,
        direction: 'incoming',
        remoteRequestId: input.remoteRequestId,
        requestedAccessLevel: input.requestedAccessLevel,
        requestedScopes: [...new Set(input.requestedScopes)],
        reason: input.reason ?? null,
        requestedByUserId: input.originUserId ?? null,
        requestedByEmail: input.originUserEmail ?? null,
        requestedByName: input.originUserName ?? null,
        status: 'pending_approval',
        expiresAt: Number.isFinite(expiresAt.getTime()) ? expiresAt : new Date(Date.now() + 24 * 60 * 60_000),
      },
      include: { peer: { select: { peerInstallationId: true, displayName: true } } },
    });

    await this.recorder.record({
      orgId: ctx.identity.organizationId,
      peerId: ctx.peer.id,
      peerInstallationId: ctx.peer.peerInstallationId,
      peerName: ctx.peer.displayName,
      kind: 'permission_requested',
      detail: `${ctx.peer.displayName} requested ${input.requestedAccessLevel} permissions (${input.requestedScopes.length} scopes)`,
      eventName: 'connect.permission_requested',
      eventPayload: {
        requestId: created.id,
        peerId: ctx.peer.id,
        peerInstallationId: ctx.peer.peerInstallationId,
        peerName: ctx.peer.displayName,
        requestedAccessLevel: input.requestedAccessLevel,
        requestedScopes: created.requestedScopes,
      },
    });

    return toPermissionRequestView(created);
  }
}
