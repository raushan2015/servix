// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { RemoteCapabilityName } from '@servix/types';
import type { RemoteCapabilityQueryInput } from '@servix/validation';
import { areaOfPath, can, opens } from '@servix/permissions';
import { currentContext, currentOrgId } from '../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { badRequest, notFound, problem } from '../../../core/errors/problem.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { CAPABILITY_SPECS } from '../shared/connect-capabilities.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';
import { PeerClientService } from '../shared/peer-client.service.js';

const CAPABILITY_AREA_PATH: Partial<Record<RemoteCapabilityName, string>> = {
  'server.docker.summary': '/server/docker/summary',
  'server.docker.containers': '/server/docker/containers',
  'server.vms.summary': '/server/vms/summary',
  'server.vms.list': '/server/vms',
  'server.services.overview': '/server/services',
};

@Injectable()
export class RemoteCapabilityQuery {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly prisma: PrismaService,
    private readonly identityService: ConnectIdentityService,
    private readonly peerClient: PeerClientService,
  ) {}

  async run(peerId: string, q: RemoteCapabilityQueryInput): Promise<unknown> {
    const spec = CAPABILITY_SPECS[q.capability];
    if (!spec) throw badRequest('CAPABILITY_NOT_SUPPORTED', `Unsupported remote capability: ${q.capability}`);

    const ctx = currentContext();
    if (!ctx.hostOwner) {
      throw problem(403, 'FORBIDDEN', 'Remote connected servers are accessible only within the host-owner workspace');
    }
    if (!ctx.role || !can(ctx.role, spec.localPermission, { hostOwner: true })) {
      throw problem(403, 'FORBIDDEN', `Your role does not allow this action (${spec.localPermission})`);
    }
    const areaPath = CAPABILITY_AREA_PATH[q.capability];
    const area = areaPath ? areaOfPath(areaPath) : spec.localArea ?? null;
    if (area && !opens(ctx.role, ctx.areas ?? [], area)) {
      throw problem(403, 'AREA_NOT_ALLOWED', 'This part of the server was not given to your account.');
    }

    const peer = await this.db.connectPeer.findFirst({
      where: { id: peerId },
    });
    if (!peer) throw notFound('Connected server not found');
    if (peer.trustStatus !== 'trusted') {
      throw problem(403, 'PEER_REVOKED', 'This peer connection has been revoked');
    }
    const hasRoleViewRemote = can(ctx.role, 'connect:view_remote', { hostOwner: true });
    const hasExplicitPeerGrant =
      !hasRoleViewRemote && ctx.userId
        ? Boolean(
            await this.db.connectPeerGrant.findFirst({
              where: { peerId: peer.id, userId: ctx.userId },
              select: { id: true },
            }),
          )
        : false;
    if (!hasRoleViewRemote && !hasExplicitPeerGrant) {
      throw problem(403, 'REMOTE_ACCESS_DENIED', 'Your account has not been granted access to this connected server');
    }
    if (!peer.outboundPermissions.includes(spec.scope)) {
      throw problem(403, 'PEER_SCOPE_DENIED', `Remote server has not granted permission "${spec.scope}"`);
    }

    const identity = await this.identityService.ensureIdentity(currentOrgId());
    try {
      const { data, latencyMs } = await this.peerClient.callTrustedPeer({
        identity,
        peer,
        method: 'POST',
        path: '/api/v1/connect/peer/capability',
        body: {
          capability: q.capability,
          params: {
            ...(q.window ? { window: q.window } : {}),
            ...(q.limit ? { limit: q.limit } : {}),
          },
        },
        timeoutMs: 12_000,
      });

      // Throttle lastSeenAt updates so 5s dashboard polling never thrashes PostgreSQL.
      if (!peer.lastSeenAt || Date.now() - peer.lastSeenAt.getTime() > 25_000 || peer.availabilityStatus !== 'online') {
        await this.prisma.connectPeer.update({
          where: { id: peer.id },
          data: {
            availabilityStatus: 'online',
            lastSeenAt: new Date(),
            lastLatencyMs: latencyMs,
            lastError: null,
            consecutiveFailures: 0,
          },
        }).catch(() => undefined);
      }
      return data;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Remote request failed';
      const code = err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';
      if (code === 'PEER_UNREACHABLE' || code === 'PEER_TIMEOUT') {
        await this.prisma.connectPeer.update({
          where: { id: peer.id },
          data: { availabilityStatus: 'offline', lastError: msg.slice(0, 400) },
        }).catch(() => undefined);
      }
      throw err;
    }
  }
}
