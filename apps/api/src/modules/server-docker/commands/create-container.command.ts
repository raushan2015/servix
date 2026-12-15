// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { CreateContainerInput } from '@servix/validation';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/docker/containers — pull (if needed), create and start. Step-up required. */
@Injectable()
export class CreateContainerCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: CreateContainerInput): Promise<{ id: string }> {
    return this.host.run<{ id: string }>('container.create', input.name, `Created container ${input.name} (${input.image})`, '/v1/docker/container/create', input, 15 * 60_000);
  }
}
