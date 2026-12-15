// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { z } from 'zod';
import type { removeContainerSchema } from '@servix/validation';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/docker/containers/remove — step-up required. */
@Injectable()
export class RemoveContainerCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof removeContainerSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('container.remove', input.name ?? input.id.slice(0, 12), `Removed container ${input.name ?? input.id.slice(0, 12)}${input.volumes ? ' and its volumes' : ''}`, '/v1/docker/container/remove', input, 60_000);
  }
}
