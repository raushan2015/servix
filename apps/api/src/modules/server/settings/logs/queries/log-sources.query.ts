// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { LogSource } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/logs/sources — journal, log files, services, containers and kernel logs. */
@Injectable()
export class LogSourcesQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<LogSource[]> {
    return this.agent.get<LogSource[]>('/v1/logs/sources', 30_000);
  }
}
