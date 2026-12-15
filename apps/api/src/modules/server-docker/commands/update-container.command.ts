// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { UpdateContainerInput } from '@servix/validation';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/docker/containers/update — rename, restart policy, memory and CPU limits (applied in place). */
@Injectable()
export class UpdateContainerCommand {
  constructor(private readonly host: HostActions) {}

  execute({ label, ...input }: UpdateContainerInput): Promise<{ ok: true }> {
    const name = input.name ?? label ?? input.id.slice(0, 12);
    return this.host.run<{ ok: true }>('container.update', name, `Changed the settings of container ${name}`, '/v1/docker/container/update', input, 60_000);
  }
}
