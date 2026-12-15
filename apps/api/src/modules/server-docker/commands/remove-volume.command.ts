// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/docker/volumes/remove — deletes its data; step-up required. */
@Injectable()
export class RemoveVolumeCommand {
  constructor(private readonly host: HostActions) {}

  execute(name: string): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('volume.remove', name, `Removed volume ${name}`, '/v1/docker/volumes/remove', { name }, 60_000);
  }
}
