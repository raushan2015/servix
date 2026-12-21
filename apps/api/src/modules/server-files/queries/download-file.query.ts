// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { Response } from 'express';
import { StepUpService } from '../../../core/auth/step-up.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { assertMayRead, q } from '../shared/sensitive.js';

/** GET /server/files/download?path=&inline= — streamed from the host. */
@Injectable()
export class DownloadFileQuery {
  constructor(
    private readonly agent: HostAgentClient,
    private readonly stepUp: StepUpService,
  ) {}

  async run(path: string, inline: boolean, res: Response): Promise<void> {
    await assertMayRead(this.stepUp, path);
    await this.agent.download(`/v1/files/download?path=${q(path)}&inline=${inline ? 1 : 0}`, res, res.req.headers.range);
  }
}
