// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import type { AuthenticatedPeerContext } from '../shared/peer-auth.guard.js';
import { RemoteDelegationService } from '../shared/remote-delegation.service.js';
import { PeerHttpStreamService } from '../streaming/peer-http-stream.service.js';

export const peerVmScreenFrameSchema = z.object({
  name: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,62}$/),
  originActor: z.object({
    userId: z.string().uuid(),
    email: z.string().max(320),
    name: z.string().max(120),
    role: z.string().max(32),
  }),
});

@Injectable()
export class HandlePeerVmScreenCommand {
  constructor(
    private readonly delegation: RemoteDelegationService,
    private readonly stream: PeerHttpStreamService,
  ) {}

  async execute(
    ctx: AuthenticatedPeerContext,
    input: z.infer<typeof peerVmScreenFrameSchema>,
    res: Response,
  ): Promise<void> {
    await this.delegation.resolveDestinationContext({
      identity: ctx.identity,
      peer: ctx.peer,
      scope: 'vms:console',
      localPermission: 'server:manage',
      localArea: 'vms',
      originActor: input.originActor,
    });

    await this.stream.streamAgentToPeerResponse(
      ctx,
      '/api/v1/connect/peer/vms/screen',
      `/v1/vms/screenshot?name=${encodeURIComponent(input.name)}`,
      res,
    );
  }
}
