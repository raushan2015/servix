import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { areaOfPath, can, opens, type Area, type Permission } from '@servix/permissions';
import {
  REMOTE_OPERATIONS_BY_ID,
  type ConnectOperationDispatchResponse,
} from '@servix/types';
import type { DispatchRemoteOperationInput } from '@servix/validation';
import { StepUpService } from '../../../core/auth/step-up.js';
import { currentContext, currentOrgId } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { badRequest, conflict, notFound, problem } from '../../../core/errors/problem.js';
import { ConnectEventRecorder } from '../shared/connect-event-recorder.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';
import { redactForLedger, supportsRemoteAdminProtocol } from '../shared/connect-mapper.js';
import { PeerClientService } from '../shared/peer-client.service.js';

@Injectable()
export class DispatchRemoteOperationCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly prisma: PrismaService,
    private readonly stepUp: StepUpService,
    private readonly identityService: ConnectIdentityService,
    private readonly peerClient: PeerClientService,
    private readonly recorder: ConnectEventRecorder,
  ) {}

  async execute(
    peerId: string,
    operationId: string,
    input: DispatchRemoteOperationInput,
  ): Promise<ConnectOperationDispatchResponse> {
    const spec = REMOTE_OPERATIONS_BY_ID[operationId];
    if (!spec) {
      throw badRequest('OPERATION_NOT_SUPPORTED', `Unsupported remote operation identifier: ${operationId}`);
    }
    if (spec.streaming !== 'none') {
      throw badRequest('STREAMING_REQUIRED', `Operation "${operationId}" must use its streaming peer endpoint`);
    }

    const ctx = currentContext();
    const orgId = currentOrgId();
    if (!ctx.hostOwner || !ctx.userId) {
      throw problem(403, 'FORBIDDEN', 'Remote connected servers are accessible only within the host-owner workspace');
    }

    const localPerm = spec.localPermission as Permission;
    if (!ctx.role || !can(ctx.role, localPerm, { hostOwner: true })) {
      throw problem(403, 'FORBIDDEN', `Your role does not allow this action (${localPerm})`);
    }
    if (
      ctx.readOnlyKey &&
      (spec.method !== 'GET' ||
        localPerm.endsWith(':manage') ||
        (localPerm.startsWith('automation:') && localPerm !== 'automation:read'))
    ) {
      throw problem(403, 'API_KEY_READ_ONLY', 'This API key only reads, and this remote operation needs full access.');
    }

    const area: Area | null = areaOfPath(spec.path) ?? spec.localArea ?? null;
    if (area && !opens(ctx.role, ctx.areas ?? [], area)) {
      throw problem(403, 'AREA_NOT_ALLOWED', 'This part of the server was not given to your account.');
    }

    const peer = await this.db.connectPeer.findFirst({ where: { id: peerId } });
    if (!peer) throw notFound('Connected server not found');
    if (peer.trustStatus !== 'trusted') {
      throw problem(403, 'PEER_REVOKED', 'This peer connection has been revoked');
    }
    if (!supportsRemoteAdminProtocol(peer.protocolVersion)) {
      throw problem(
        409,
        'PROTOCOL_UPGRADE_REQUIRED',
        `Connected server "${peer.displayName}" runs protocol v${peer.protocolVersion} which only supports Phase 1 read-only monitoring. Upgrade the remote server to v2.0.`,
      );
    }

    const hasRoleViewRemote = can(ctx.role, 'connect:view_remote', { hostOwner: true });
    if (!hasRoleViewRemote) {
      const grant = await this.db.connectPeerGrant.findFirst({
        where: { peerId: peer.id, userId: ctx.userId },
        select: { id: true },
      });
      if (!grant) {
        throw problem(403, 'REMOTE_ACCESS_DENIED', 'Your account has not been granted access to this connected server');
      }
    }

    if (!peer.outboundPermissions.includes(spec.scope)) {
      throw problem(
        403,
        'PEER_SCOPE_DENIED',
        `Remote server "${peer.displayName}" has not granted "${spec.scope}" permission.`,
      );
    }

    if (spec.destructive || spec.expectedDisconnect) {
      if (input.confirmation?.installationId !== peer.peerInstallationId) {
        throw badRequest(
          'CONFIRMATION_REQUIRED',
          `Destructive operation "${spec.operationId}" requires explicit confirmation targeting server "${peer.displayName}" (${peer.peerInstallationId}).`,
        );
      }
    }

    const stepUpUntil = await this.stepUp.until(ctx.sessionId);
    if (spec.stepUp && !stepUpUntil) {
      throw problem(403, 'STEP_UP_REQUIRED', 'Confirm your password to continue');
    }

    const operationUuid = input.operationUuid ?? randomUUID();
    const targetResource = input.targetResource ?? input.confirmation?.targetResource ?? null;
    const trackInLedger = spec.method !== 'GET' || spec.audit !== 'none';

    if (trackInLedger) {
      const existing = await this.prisma.connectOperation.findUnique({
        where: {
          organizationId_role_operationUuid: {
            organizationId: orgId,
            role: 'origin',
            operationUuid,
          },
        },
      });
      if (existing) {
        if (existing.status === 'completed') {
          return {
            operationUuid: existing.operationUuid,
            replayed: true,
            expectedDisconnect: existing.expectedDisconnect,
            status: 'completed',
            data: (existing.responseBody as ConnectOperationDispatchResponse['data']) ?? { ok: true },
          };
        }
        if (existing.status === 'running' || existing.status === 'accepted') {
          throw conflict('OPERATION_IN_PROGRESS', 'This remote operation is still running on the target server');
        }
        if (existing.status === 'unknown' || (existing.status === 'failed' && !spec.idempotent)) {
          throw conflict(
            'OPERATION_OUTCOME_UNKNOWN',
            `Previous non-idempotent operation (${existing.operationUuid}) ended in state "${existing.status}". Check operation status on "${peer.displayName}" before retrying.`,
          );
        }
      }

      await this.prisma.connectOperation.upsert({
        where: {
          organizationId_role_operationUuid: {
            organizationId: orgId,
            role: 'origin',
            operationUuid,
          },
        },
        create: {
          organizationId: orgId,
          role: 'origin',
          operationUuid,
          peerId: peer.id,
          peerInstallationId: peer.peerInstallationId,
          operationName: spec.operationId,
          scope: spec.scope,
          targetResource,
          originUserId: ctx.userId,
          originUserEmail: ctx.email ?? null,
          originUserName: ctx.userName ?? null,
          status: 'accepted',
          idempotent: spec.idempotent,
          destructive: spec.destructive,
          expectedDisconnect: spec.expectedDisconnect,
          correlationId: operationUuid,
        },
        update: {
          status: 'accepted',
          errorCode: null,
          errorMessage: null,
        },
      });
    }

    const identity = await this.identityService.ensureIdentity(orgId);
    const frameBody = {
      operationUuid,
      operationName: spec.operationId,
      ...(input.params ? { params: input.params } : {}),
      ...(input.query ? { query: input.query } : {}),
      ...(input.body !== undefined ? { body: input.body } : {}),
      ...(targetResource ? { targetResource } : {}),
      originActor: {
        userId: ctx.userId,
        email: ctx.email ?? 'unknown@servix.local',
        name: ctx.userName ?? 'Servix User',
        role: ctx.role,
      },
      ...(stepUpUntil
        ? {
            stepUpProof: {
              verifiedAt: new Date().toISOString(),
              method: ctx.mobileBearerSession ? 'mobile_bearer' : 'password_step_up',
            },
          }
        : {}),
      ...(input.confirmation ? { confirmation: input.confirmation } : {}),
    };

    try {
      const { data, latencyMs } = await this.peerClient.callTrustedPeer<{
        operationUuid: string;
        replayed: boolean;
        expectedDisconnect: boolean;
        status: string;
        data: ConnectOperationDispatchResponse['data'];
      }>({
        identity,
        peer,
        method: 'POST',
        path: '/api/v1/connect/peer/operation',
        body: frameBody,
        timeoutMs: spec.timeoutMs,
      });

      const nextStatus = spec.expectedDisconnect
        ? spec.operationId.includes('reboot') || spec.operationId.includes('shutdown')
          ? 'restarting'
          : 'reconnecting'
        : 'online';

      if (
        spec.expectedDisconnect ||
        !peer.lastSeenAt ||
        Date.now() - peer.lastSeenAt.getTime() > 25_000 ||
        peer.availabilityStatus !== 'online'
      ) {
        await this.prisma.connectPeer
          .update({
            where: { id: peer.id },
            data: {
              availabilityStatus: nextStatus,
              lastSeenAt: new Date(),
              lastLatencyMs: latencyMs,
              lastError: null,
              consecutiveFailures: 0,
            },
          })
          .catch(() => undefined);
      }

      if (trackInLedger) {
        await this.prisma.connectOperation.update({
          where: {
            organizationId_role_operationUuid: {
              organizationId: orgId,
              role: 'origin',
              operationUuid,
            },
          },
          data: {
            status: 'completed',
            responseStatus: 200,
            responseBody: redactForLedger(data.data) as object,
            completedAt: new Date(),
          },
        });
        await this.recorder.record({
          orgId,
          peerId: peer.id,
          peerInstallationId: peer.peerInstallationId,
          peerName: peer.displayName,
          kind: 'operation_executed',
          detail: `Dispatched ${spec.operationId} to ${peer.displayName}`,
          actorUserId: ctx.userId,
          correlationId: operationUuid,
          eventName: 'connect.operation_executed',
          eventPayload: {
            operationUuid,
            operationName: spec.operationId,
            scope: spec.scope,
            targetResource,
            peerId: peer.id,
            peerInstallationId: peer.peerInstallationId,
            originUserEmail: ctx.email ?? null,
            correlationId: operationUuid,
          },
        });
      }

      return {
        operationUuid,
        replayed: data.replayed === true,
        expectedDisconnect: spec.expectedDisconnect,
        status: 'completed',
        data: (data.data ?? {}) as Record<string, unknown>,
      };
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : 'OPERATION_FAILED';
      const msg = err instanceof Error ? err.message : 'Remote operation failed';
      const isNetworkAmbiguous = code === 'PEER_TIMEOUT' || code === 'PEER_UNREACHABLE';

      if (isNetworkAmbiguous) {
        const nextAvail = spec.expectedDisconnect
          ? spec.operationId.includes('reboot') || spec.operationId.includes('shutdown')
            ? 'restarting'
            : 'reconnecting'
          : 'offline';
        await this.prisma.connectPeer
          .update({
            where: { id: peer.id },
            data: { availabilityStatus: nextAvail, lastError: msg.slice(0, 400) },
          })
          .catch(() => undefined);
      }

      if (trackInLedger) {
        await this.prisma.connectOperation
          .update({
            where: {
              organizationId_role_operationUuid: {
                organizationId: orgId,
                role: 'origin',
                operationUuid,
              },
            },
            data: {
              status: isNetworkAmbiguous ? 'unknown' : 'failed',
              errorCode: code.slice(0, 64),
              errorMessage: msg.slice(0, 500),
              completedAt: isNetworkAmbiguous ? null : new Date(),
            },
          })
          .catch(() => undefined);
      }

      if (spec.expectedDisconnect && isNetworkAmbiguous) {
        throw problem(
          503,
          'EXPECTED_PEER_DISCONNECT',
          `${peer.displayName} may be restarting or applying a connectivity change. Do not repeat the operation until connectivity resumes.`,
        );
      }

      throw err;
    }
  }
}
