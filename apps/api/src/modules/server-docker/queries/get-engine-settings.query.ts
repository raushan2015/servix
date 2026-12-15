// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { DockerEngineSettings } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/docker/engine — the engine's settings file (daemon.json) and what waits for a restart. */
@Injectable()
export class GetEngineSettingsQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<DockerEngineSettings> {
    return this.agent.get<DockerEngineSettings>(`/v1/docker/engine`);
  }
}
