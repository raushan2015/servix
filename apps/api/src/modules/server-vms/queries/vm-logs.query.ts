// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

const q = encodeURIComponent;

/** GET /server/vms/:name/logs — tail of the QEMU log. */
@Injectable()
export class VmLogsQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(name: string, tail: number): Promise<{ logs: string }> {
    return this.agent.get<{ logs: string }>(`/v1/vms/logs?name=${q(name)}&tail=${tail}`);
  }
}
