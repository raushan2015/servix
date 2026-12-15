// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { StackFile } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/docker/stacks/:name/file — the compose file of a stack deployed here. */
@Injectable()
export class StackFileQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(name: string): Promise<StackFile> {
    return this.agent.get<StackFile>(`/v1/docker/stacks/file?name=${encodeURIComponent(name)}`);
  }
}
