// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { RegistryItem } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/docker/registries — registries the host is logged in to (no credentials). */
@Injectable()
export class ListRegistriesQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<RegistryItem[]> {
    return this.agent.get<RegistryItem[]>(`/v1/docker/registries`);
  }
}
