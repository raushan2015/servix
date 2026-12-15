// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/boot/kernel-config — a kernel's build configuration. */
@Injectable()
export class KernelConfigQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(version?: string): Promise<{ text: string; path: string }> {
    return this.agent.get<{ text: string; path: string }>(`/v1/boot/kernel-config${version ? `?version=${encodeURIComponent(version)}` : ''}`, 30_000);
  }
}
