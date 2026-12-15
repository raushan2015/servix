// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { VmLogin } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/vms/:name/login — the user names and the password Servix installed the VM's system with. */
@Injectable()
export class VmLoginQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(name: string): Promise<{ login: VmLogin | null }> {
    return this.agent.get<{ login: VmLogin | null }>(`/v1/vms/login?name=${encodeURIComponent(name)}`);
  }
}
