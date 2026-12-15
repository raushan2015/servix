// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { RecreateContainerInput } from '@servix/validation';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/docker/containers/recreate — make a container again with changed image, ports, volumes, devices… (pulls the image if needed). Step-up required. */
@Injectable()
export class RecreateContainerCommand {
  constructor(private readonly host: HostActions) {}

  execute({ label, ...input }: RecreateContainerInput): Promise<{ id: string }> {
    const was = label ?? input.name;
    return this.host.run<{ id: string }>('container.recreate', input.name, `Made container ${was} again with changed settings${was === input.name ? '' : ` as ${input.name}`} (${input.image})`, '/v1/docker/container/recreate', input, 15 * 60_000);
  }
}
