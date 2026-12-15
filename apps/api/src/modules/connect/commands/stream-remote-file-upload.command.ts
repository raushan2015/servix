// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { FileEntry } from '@servix/types';
import type { Request } from 'express';
import { problem } from '../../../core/errors/problem.js';
import { PeerHttpStreamService } from '../streaming/peer-http-stream.service.js';

const MAX_UPLOAD = 4 * 1024 * 1024 * 1024;

@Injectable()
export class StreamRemoteFileUploadCommand {
  constructor(private readonly stream: PeerHttpStreamService) {}

  async execute(
    peerId: string,
    dir: string,
    name: string,
    overwrite: boolean,
    req: Request,
  ): Promise<FileEntry> {
    if (Number(req.headers['content-length'] ?? 0) > MAX_UPLOAD) {
      throw problem(413, 'TOO_LARGE', 'Files up to 4 GB can be uploaded here');
    }
    const auth = await this.stream.authorizeOrigin({
      peerId,
      scope: 'files:upload',
      localPermission: 'server:manage',
      localArea: 'files',
      requireStepUp: overwrite,
    });
    return this.stream.pipeUploadToPeer<FileEntry>({
      auth,
      peerPath: '/api/v1/connect/peer/files/upload',
      meta: {
        dir,
        name,
        overwrite,
        originActor: {
          userId: auth.userId,
          email: auth.email,
          name: auth.userName,
          role: auth.role,
        },
        ...(auth.stepUpProof ? { stepUpProof: auth.stepUpProof } : {}),
      },
      fromReq: req,
    });
  }
}
