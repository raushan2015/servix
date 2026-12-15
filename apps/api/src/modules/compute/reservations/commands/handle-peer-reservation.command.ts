// Author: RAUSHAN KUMAR CHAUDHARY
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
    const requiredScope = input.workloadCategory === 'diagnostic' ? 'compute:diagnostics:run' : 'compute:workloads:execute';
    if (!ctx.peer.inboundPermissions.includes(requiredScope)) {
      throw problem(403, 'PEER_SCOPE_DENIED', `Peer is not authorized for ${requiredScope}`);
    }

    return this.createCmd.execute({
      orgId: ctx.identity.organizationId,
      requestingInstallationId: ctx.peer.peerInstallationId,
      peerId: ctx.peer.id,
      input,
    });
  }
}
