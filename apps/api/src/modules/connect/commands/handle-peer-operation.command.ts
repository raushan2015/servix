import { Injectable } from '@nestjs/common';
import { can, type Permission } from '@servix/permissions';
import { REMOTE_OPERATIONS_BY_ID } from '@servix/types';
import type { PeerOperationFrameInput } from '@servix/validation';
import { RequestContextStore } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { badRequest, conflict, problem } from '../../../core/errors/problem.js';
import { RemoteOperationDispatcherService } from '../operations/remote-operation-dispatcher.service.js';
import { ConnectEventRecorder } from '../shared/connect-event-recorder.js';
import { redactForLedger } from '../shared/connect-mapper.js';
import type { AuthenticatedPeerContext } from '../shared/peer-auth.guard.js';
import { RemoteDelegationService } from '../shared/remote-delegation.service.js';

@Injectable()
export class HandlePeerOperationCommand {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dispatcher: RemoteOperationDispatcherService,
    private readonly delegation: RemoteDelegationService,
    private readonly recorder: ConnectEventRecorder,
  ) {}

  async execute(
    ctx: AuthenticatedPeerContext,
    input: PeerOperationFrameInput,
  ): Promise<{
    operationUuid: string;
    replayed: boolean;
    expectedDisconnect: boolean;
    status: string;
    data: unknown;
  }> {
    const spec = REMOTE_OPERATIONS_BY_ID[input.operationName];
    if (!spec) {
      throw badRequest('OPERATION_NOT_SUPPORTED', `Unsupported remote operation: ${input.operationName}`);
    }
    if (spec.streaming !== 'none') {
      throw badRequest('STREAMING_REQUIRED', `Operation ${spec.operationId} must use a streaming peer endpoint`);
    }

    const { permission, stepUp } = this.dispatcher.getHandlerSecurity(spec);
    const localPermission = (permission || spec.localPermission) as Permission;

    if (spec.destructive || spec.expectedDisconnect) {
      if (input.confirmation?.installationId !== ctx.identity.installationId) {
        throw problem(
          400,
          'CONFIRMATION_MISMATCH',
          'Destructive operation requires explicit target installation confirmation',
        );
      }
    }

    const delegatedCtx = await this.delegation.resolveDestinationContext({
      identity: ctx.identity,
      peer: ctx.peer,
      scope: spec.scope,
      localPermission,
      localArea: spec.localArea,
      stepUpRequired: stepUp,
      originActor: input.originActor,
      stepUpProof: input.stepUpProof,
      correlationId: input.operationUuid,
    });

    if (delegatedCtx.role && !can(delegatedCtx.role, localPermission, { hostOwner: true })) {
      throw problem(403, 'DESTINATION_RBAC_DENIED', 'Delegated account lacks required destination permission');
    }

    const trackInLedger = spec.method !== 'GET' || spec.audit !== 'none';
    if (trackInLedger) {
      const existing = await this.prisma.connectOperation.findUnique({
        where: {
          organizationId_role_operationUuid: {
            organizationId: ctx.identity.organizationId,
            role: 'destination',
            operationUuid: input.operationUuid,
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
            data: (existing.responseBody ?? { ok: true }) as Record<string, unknown>,
          };
        }
        if (existing.status === 'running' || existing.status === 'accepted') {
          throw conflict('OPERATION_IN_PROGRESS', 'An identical remote operation is currently executing');
        }
        if (existing.status === 'failed' && !spec.idempotent) {
          throw conflict(
            'NON_IDEMPOTENT_RETRY_BLOCKED',
            `Operation ${existing.operationUuid} already failed (${existing.errorCode ?? 'ERROR'}). Start a fresh operation instead of repeating.`,
          );
        }
      }

      await this.prisma.connectOperation.upsert({
        where: {
          organizationId_role_operationUuid: {
            organizationId: ctx.identity.organizationId,
            role: 'destination',
            operationUuid: input.operationUuid,
          },
        },
        create: {
          organizationId: ctx.identity.organizationId,
          role: 'destination',
          operationUuid: input.operationUuid,
          peerId: ctx.peer.id,
          peerInstallationId: ctx.peer.peerInstallationId,
          operationName: spec.operationId,
          scope: spec.scope,
          targetResource: input.targetResource?.slice(0, 256) ?? null,
          originUserId: input.originActor.userId,
          originUserEmail: input.originActor.email,
          originUserName: input.originActor.name,
          delegatedUserId: delegatedCtx.userId ?? null,
          status: 'running',
          idempotent: spec.idempotent,
          destructive: spec.destructive,
          expectedDisconnect: spec.expectedDisconnect,
          correlationId: input.operationUuid,
        },
        update: {
          status: 'running',
          errorCode: null,
          errorMessage: null,
        },
      });
    }

    if (!ctx.peer.lastSeenAt || Date.now() - ctx.peer.lastSeenAt.getTime() > 30_000) {
      await this.prisma.connectPeer
        .update({
          where: { id: ctx.peer.id },
          data: { availabilityStatus: 'online', lastSeenAt: new Date() },
        })
        .catch(() => undefined);
    }

    try {
      const result = await RequestContextStore.run(delegatedCtx, () =>
        this.dispatcher.dispatchJson(spec, {
          params: input.params,
          query: input.query,
          body: input.body,
        }),
      );

      if (trackInLedger) {
        await this.prisma.connectOperation.update({
          where: {
            organizationId_role_operationUuid: {
              organizationId: ctx.identity.organizationId,
              role: 'destination',
              operationUuid: input.operationUuid,
            },
          },
          data: {
            status: 'completed',
            responseStatus: 200,
            responseBody: redactForLedger(result) as object,
            completedAt: new Date(),
          },
        });

        await this.recorder.record({
          orgId: ctx.identity.organizationId,
          peerId: ctx.peer.id,
          peerInstallationId: ctx.peer.peerInstallationId,
          peerName: ctx.peer.displayName,
          kind: 'operation_executed',
          detail: `Remote ${spec.operationId} on ${input.targetResource ?? spec.path} by ${input.originActor.email}`,
          actorUserId: delegatedCtx.userId ?? null,
          correlationId: input.operationUuid,
          eventName: 'connect.operation_executed',
          eventPayload: {
            operationUuid: input.operationUuid,
            operationName: spec.operationId,
            scope: spec.scope,
            targetResource: input.targetResource ?? null,
            peerId: ctx.peer.id,
            peerInstallationId: ctx.peer.peerInstallationId,
            originUserEmail: input.originActor.email,
            delegatedUserId: delegatedCtx.userId ?? null,
            correlationId: input.operationUuid,
          },
        });
      }

      return {
        operationUuid: input.operationUuid,
        replayed: false,
        expectedDisconnect: spec.expectedDisconnect,
        status: 'completed',
        data: (result ?? {}) as Record<string, unknown>,
      };
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : 'OPERATION_FAILED';
      const msg = err instanceof Error ? err.message : 'Remote operation failed';
      if (trackInLedger) {
        await this.prisma.connectOperation
          .update({
            where: {
              organizationId_role_operationUuid: {
                organizationId: ctx.identity.organizationId,
                role: 'destination',
                operationUuid: input.operationUuid,
              },
            },
            data: {
              status: 'failed',
              errorCode: code.slice(0, 64),
              errorMessage: msg.slice(0, 500),
              completedAt: new Date(),
            },
          })
          .catch(() => undefined);

        await this.recorder
          .record({
            orgId: ctx.identity.organizationId,
            peerId: ctx.peer.id,
            peerInstallationId: ctx.peer.peerInstallationId,
            peerName: ctx.peer.displayName,
            kind: 'operation_failed',
            detail: `Remote ${spec.operationId} failed (${code}): ${msg.slice(0, 180)}`,
            actorUserId: delegatedCtx.userId ?? null,
            correlationId: input.operationUuid,
            eventName: 'connect.operation_failed',
            eventPayload: {
              operationUuid: input.operationUuid,
              operationName: spec.operationId,
              scope: spec.scope,
              targetResource: input.targetResource ?? null,
              peerId: ctx.peer.id,
              peerInstallationId: ctx.peer.peerInstallationId,
              originUserEmail: input.originActor.email,
              error: msg.slice(0, 300),
              correlationId: input.operationUuid,
            },
          })
          .catch(() => undefined);
      }
      throw err;
    }
  }
}
