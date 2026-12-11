import { Injectable } from '@nestjs/common';
import type { ComputeReservationView } from '@servix/types';
import type { CreateComputeReservationInput } from '@servix/validation';
import { problem } from '../../../../core/errors/problem.js';
import type { AuthenticatedPeerContext } from '../../../connect/shared/peer-auth.guard.js';
import { CreateComputeReservationCommand } from './create-reservation.command.js';

@Injectable()
export class HandlePeerComputeReservationCommand {
  constructor(private readonly createCmd: CreateComputeReservationCommand) {}

  async execute(ctx: AuthenticatedPeerContext, input: CreateComputeReservationInput): Promise<ComputeReservationView> {
    if (!ctx.peer.inboundPermissions.includes('compute:diagnostics:run')) {
      throw problem(403, 'PEER_SCOPE_DENIED', 'Peer is not authorized for compute:diagnostics:run');
    }

    return this.createCmd.execute({
      orgId: ctx.identity.organizationId,
      requestingInstallationId: ctx.peer.peerInstallationId,
      peerId: ctx.peer.id,
      input,
    });
  }
}
