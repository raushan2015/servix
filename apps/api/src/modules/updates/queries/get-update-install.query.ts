// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HostTask, UpdateInstall } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { updateProgress } from '../shared/update-progress.js';

/** GET /updates/install — how far the update started from the panel got; idle when none was. */
@Injectable()
export class GetUpdateInstallQuery {
  constructor(private readonly agent: HostAgentClient) {}

  async run(): Promise<UpdateInstall> {
    if (!this.agent.configured) return updateProgress(null);
    const { task } = await this.agent.get<{ task: HostTask | null }>('/v1/panel-update', 20_000);
    return updateProgress(task);
  }
}
