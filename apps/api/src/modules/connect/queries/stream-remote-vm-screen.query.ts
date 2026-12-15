// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { Response } from 'express';
import { PeerHttpStreamService } from '../streaming/peer-http-stream.service.js';

@Injectable()
export class StreamRemoteVmScreenQuery {
  constructor(private readonly stream: PeerHttpStreamService) {}

  async run(peerId: string, vmName: string, res: Response): Promise<void> {
    const auth = await this.stream.authorizeOrigin({
      peerId,
      scope: 'vms:console',
      localPermission: 'server:manage',
      localArea: 'vms',
    });
    await this.stream.pipeDownloadFromPeer({
      auth,
      peerPath: '/api/v1/connect/peer/vms/screen',
      payload: {
        name: vmName,
        originActor: {
          userId: auth.userId,
          email: auth.email,
          name: auth.userName,
          role: auth.role,
        },
      },
      toRes: res,
    });
  }
}
