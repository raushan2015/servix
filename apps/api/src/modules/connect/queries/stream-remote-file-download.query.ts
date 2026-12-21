// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { Response } from 'express';
import { isSensitive } from '../../server-files/shared/sensitive.js';
import { PeerHttpStreamService } from '../streaming/peer-http-stream.service.js';

@Injectable()
export class StreamRemoteFileDownloadQuery {
  constructor(private readonly stream: PeerHttpStreamService) {}

  async run(peerId: string, path: string, inline: boolean, res: Response): Promise<void> {
    const auth = await this.stream.authorizeOrigin({
      peerId,
      scope: 'files:download',
      localPermission: 'server:read',
      localArea: 'files',
      requireStepUp: isSensitive(path),
    });
    await this.stream.pipeDownloadFromPeer({
      auth,
      peerPath: '/api/v1/connect/peer/files/download',
      payload: {
        path,
        inline,
        range: res.req.headers.range,
        originActor: {
          userId: auth.userId,
          email: auth.email,
          name: auth.userName,
          role: auth.role,
        },
        ...(auth.stepUpProof ? { stepUpProof: auth.stepUpProof } : {}),
      },
      toRes: res,
    });
  }
}
