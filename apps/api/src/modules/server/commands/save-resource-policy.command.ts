// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ResourcePolicy } from '@servix/types';
import { HostActions } from '../../../core/host-agent/host-actions.js';

@Injectable()
export class SaveResourcePolicyCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: ResourcePolicy): Promise<ResourcePolicy> {
    return this.host.run<ResourcePolicy>('server.resource_policy', 'Resource manager',
      JSON.stringify(input), '/v1/resource-manager', input);
  }
}
