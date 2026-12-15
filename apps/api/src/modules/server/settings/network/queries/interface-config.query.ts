// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { InterfaceConfig } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/network/config — an interface's saved IP configuration and the tool that owns it. */
@Injectable()
export class InterfaceConfigQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(name: string): Promise<InterfaceConfig> {
    return this.agent.get<InterfaceConfig>(`/v1/network/config?name=${encodeURIComponent(name)}`, 30_000);
  }
}
