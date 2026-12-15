// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HistoryWindow, HostHistory } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/history?window=1h|6h|1d|7d — CPU, RAM, network and disk I/O series. */
@Injectable()
export class ServerHistoryQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(window: HistoryWindow): Promise<HostHistory> {
    return this.agent.get<HostHistory>(`/v1/history?window=${window}`);
  }
}
