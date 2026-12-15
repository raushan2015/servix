// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { AvailableKernel } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/boot/available — kernels the package manager can install. */
@Injectable()
export class AvailableKernelsQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<AvailableKernel[]> {
    return this.agent.get<AvailableKernel[]>('/v1/boot/available', 180_000);
  }
}
