// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { EnvironmentSettings } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/system/environment — /etc/environment and a root login shell's variables (secrets hidden). */
@Injectable()
export class EnvironmentQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<EnvironmentSettings> {
    return this.agent.get<EnvironmentSettings>('/v1/environment', 30_000);
  }
}
