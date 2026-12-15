// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { NetTrafficPoint } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/network/traffic — one interface's throughput over the last hour (10 s points). */
@Injectable()
export class InterfaceTrafficQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(name: string): Promise<NetTrafficPoint[]> {
    return this.agent.get<NetTrafficPoint[]>(`/v1/network/traffic?name=${encodeURIComponent(name)}`, 15_000);
  }
}
