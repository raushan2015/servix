// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { FileContent } from '@servix/types';
import { StepUpService } from '../../../core/auth/step-up.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { assertMayRead, q } from '../shared/sensitive.js';

/** GET /server/files/read?path= — text up to 2 MB (secret-looking files need step-up). */
@Injectable()
export class ReadFileQuery {
  constructor(private readonly agent: HostAgentClient,
    private readonly stepUp: StepUpService,) {}

  async run(path: string): Promise<FileContent> {
    await assertMayRead(this.stepUp, path);
    return this.agent.get<FileContent>(`/v1/files/read?path=${q(path)}`);
  }
}
