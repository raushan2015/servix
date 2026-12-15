// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/docker/volumes */
@Injectable()
export class CreateVolumeCommand {
  constructor(private readonly host: HostActions) {}

  execute(name: string): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('volume.create', name, `Created volume ${name}`, '/v1/docker/volumes/create', { name }, 30_000);
  }
}
