// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { Response } from 'express';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { notFound } from '../../../core/errors/problem.js';
import { FileShares } from '../shared/file-shares.js';

/** GET /public/files/:token — the file behind a share link, while the link is valid. */
@Injectable()
export class SharedDownloadQuery {
  constructor(
    private readonly agent: HostAgentClient,
    private readonly shares: FileShares,
  ) {}

  async run(token: string, res: Response): Promise<void> {
    const path = await this.shares.pathOf(token);
    if (!path) throw notFound('Link');
    await this.agent.download(`/v1/files/download?path=${encodeURIComponent(path)}&inline=0`, res);
  }
}
