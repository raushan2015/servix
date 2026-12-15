// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/docker/stacks/update — save the compose file and apply it. Step-up required. */
@Injectable()
export class UpdateStackCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: { name: string; content: string }): Promise<{ output: string }> {
    return this.host.run<{ output: string }>('stack.update', input.name, `Changed the compose file of stack ${input.name}`, '/v1/docker/stacks/update', input, 16 * 60_000);
  }
}
