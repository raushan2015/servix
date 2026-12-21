// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import { isSensitive, q } from '../../server-files/shared/sensitive.js';
import type { AuthenticatedPeerContext } from '../shared/peer-auth.guard.js';
import { RemoteDelegationService } from '../shared/remote-delegation.service.js';
import { PeerHttpStreamService } from '../streaming/peer-http-stream.service.js';

export const peerFileDownloadFrameSchema = z.object({
  path: z.string().min(1).max(4096),
  inline: z.boolean().default(false),
  range: z.string().max(64).regex(/^bytes=\d*-\d*$/i).optional(),
  originActor: z.object({
    userId: z.string().uuid(),
    email: z.string().max(320),
    name: z.string().max(120),
    role: z.string().max(32),
  }),
  stepUpProof: z
    .object({
      verifiedAt: z.string().min(10).max(64),
      method: z.enum(['password_step_up', 'mobile_bearer']),
    })
    .optional(),
});

@Injectable()
export class HandlePeerFileDownloadCommand {
  constructor(
    private readonly delegation: RemoteDelegationService,
    private readonly stream: PeerHttpStreamService,
  ) {}

  async execute(
    ctx: AuthenticatedPeerContext,
    input: z.infer<typeof peerFileDownloadFrameSchema>,
    res: Response,
  ): Promise<void> {
    await this.delegation.resolveDestinationContext({
      identity: ctx.identity,
      peer: ctx.peer,
      scope: 'files:download',
      localPermission: 'server:read',
      localArea: 'files',
      stepUpRequired: isSensitive(input.path),
      originActor: input.originActor,
      stepUpProof: input.stepUpProof,
    });

    await this.stream.streamAgentToPeerResponse(
      ctx,
      '/api/v1/connect/peer/files/download',
      `/v1/files/download?path=${q(input.path)}&inline=${input.inline ? 1 : 0}`,
      res,
      input.range,
    );
  }
}
