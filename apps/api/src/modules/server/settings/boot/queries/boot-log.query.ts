// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/boot/logs — the start of this boot (journal or dmesg). */
@Injectable()
export class BootLogQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(lines: number): Promise<{ lines: string[]; source: string }> {
    return this.agent.get<{ lines: string[]; source: string }>(`/v1/boot/logs?lines=${lines}`, 30_000);
  }
}
