// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { KernelInfo } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/boot/kernel — the running kernel and hardware support. */
@Injectable()
export class KernelInfoQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<KernelInfo> {
    return this.agent.get<KernelInfo>('/v1/boot/kernel', 30_000);
  }
}
