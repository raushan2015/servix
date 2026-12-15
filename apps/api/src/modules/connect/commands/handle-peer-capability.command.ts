// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { PeerCapabilityRequestInput } from '@servix/validation';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { problem } from '../../../core/errors/problem.js';
import { CAPABILITY_SPECS, ConnectCapabilitiesService } from '../shared/connect-capabilities.js';
import type { AuthenticatedPeerContext } from '../shared/peer-auth.guard.js';

@Injectable()
export class HandlePeerCapabilityCommand {
  constructor(
    private readonly prisma: PrismaService,
    private readonly capabilities: ConnectCapabilitiesService,
  ) {}

  async execute(ctx: AuthenticatedPeerContext, input: PeerCapabilityRequestInput): Promise<unknown> {
    const spec = CAPABILITY_SPECS[input.capability];
    if (!spec) {
      throw problem(400, 'CAPABILITY_NOT_SUPPORTED', `Unsupported capability: ${input.capability}`);
    }

    if (!ctx.peer.inboundPermissions.includes(spec.scope)) {
      throw problem(403, 'PEER_SCOPE_DENIED', `Peer is not authorized for scope ${spec.scope}`);
    }

    if (!ctx.peer.lastSeenAt || Date.now() - ctx.peer.lastSeenAt.getTime() > 30_000) {
      await this.prisma.connectPeer.update({
        where: { id: ctx.peer.id },
        data: { availabilityStatus: 'online', lastSeenAt: new Date() },
      }).catch(() => undefined);
    }

    return this.capabilities.executeLocal(ctx.identity.organizationId, input.capability, input.params);
  }
}
