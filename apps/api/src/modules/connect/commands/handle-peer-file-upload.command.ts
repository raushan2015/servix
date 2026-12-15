// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { FileEntry } from '@servix/types';
import type { Request } from 'express';
import { z } from 'zod';
import { RequestContextStore } from '../../../core/context/request-context.js';
import { problem } from '../../../core/errors/problem.js';
import { HostActions } from '../../../core/host-agent/host-actions.js';
import { q } from '../../server-files/shared/sensitive.js';
import { openPeerMessage } from '../shared/connect-crypto.js';
import type { AuthenticatedPeerContext } from '../shared/peer-auth.guard.js';
import { RemoteDelegationService } from '../shared/remote-delegation.service.js';
import { PeerHttpStreamService } from '../streaming/peer-http-stream.service.js';

const peerUploadMetaSchema = z.object({
  dir: z.string().min(1).max(4096),
  name: z.string().min(1).max(255),
  overwrite: z.boolean().default(false),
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
export class HandlePeerFileUploadCommand {
  constructor(
    private readonly delegation: RemoteDelegationService,
    private readonly stream: PeerHttpStreamService,
    private readonly host: HostActions,
  ) {}

  async execute(ctx: AuthenticatedPeerContext, req: Request): Promise<FileEntry> {
    const sealedMeta = req.header('x-servix-peer-meta')?.trim();
    if (!sealedMeta) {
      throw problem(400, 'VALIDATION_FAILED', 'Missing encrypted upload metadata');
    }
    const ts = req.header('x-servix-timestamp')?.trim() ?? '';
    const cleanPath = '/api/v1/connect/peer/files/upload';
    let parsedMeta: z.infer<typeof peerUploadMetaSchema>;
    try {
      const plain = openPeerMessage(
        ctx.peerSecret,
        ctx.nonce,
        `meta:${ctx.peer.peerInstallationId}:${ctx.identity.installationId}:${ts}:${cleanPath}`,
        sealedMeta,
      );
      const v = peerUploadMetaSchema.safeParse(JSON.parse(plain));
      if (!v.success) throw new Error('bad meta');
      parsedMeta = v.data;
    } catch {
      throw problem(400, 'PEER_FRAME_INVALID', 'Invalid encrypted upload metadata');
    }

    const delegatedCtx = await this.delegation.resolveDestinationContext({
      identity: ctx.identity,
      peer: ctx.peer,
      scope: 'files:upload',
      localPermission: 'server:manage',
      localArea: 'files',
      stepUpRequired: parsedMeta.overwrite,
      originActor: parsedMeta.originActor,
      stepUpProof: parsedMeta.stepUpProof,
    });

    const entry = await this.stream.streamPeerUploadToAgent<FileEntry>(
      ctx,
      cleanPath,
      `/v1/files/upload?dir=${q(parsedMeta.dir)}&name=${encodeURIComponent(parsedMeta.name)}&overwrite=${parsedMeta.overwrite ? 1 : 0}`,
      req,
    );

    RequestContextStore.run(delegatedCtx, () =>
      this.host.record('file.upload', entry.path, `Uploaded ${entry.path} (via ${ctx.peer.displayName})`),
    );

    return entry;
  }
}
