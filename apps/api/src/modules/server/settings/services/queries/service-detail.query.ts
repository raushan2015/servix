// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HostServiceDetail } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/services/detail — one service: PID, memory, CPU, unit file, dependencies. */
@Injectable()
export class ServiceDetailQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(name: string): Promise<HostServiceDetail> {
    return this.agent.get<HostServiceDetail>(`/v1/services/detail?name=${encodeURIComponent(name)}`, 30_000);
  }
}
