// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { KernelModule } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/boot/modules — loaded kernel modules. */
@Injectable()
export class KernelModulesQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<KernelModule[]> {
    return this.agent.get<KernelModule[]>('/v1/boot/modules', 30_000);
  }
}
