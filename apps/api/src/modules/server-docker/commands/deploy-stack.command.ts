// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { DeployStackInput } from '@servix/validation';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/docker/stacks — write the compose files and `docker compose up -d`. Step-up required. */
@Injectable()
export class DeployStackCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: DeployStackInput): Promise<{ output: string; notes: string[] }> {
    return this.host.run<{ output: string; notes: string[] }>('stack.deploy', input.name, `Deployed stack ${input.name} (${input.source === 'template' ? input.template : input.source})`, '/v1/docker/stacks/deploy', input, 20 * 60_000);
  }
}
