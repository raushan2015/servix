// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/docker/images/remove — step-up required. */
@Injectable()
export class RemoveImageCommand {
  constructor(private readonly host: HostActions) {}

  execute(id: string, force: boolean): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('image.remove', id, `Removed image ${id}`, '/v1/docker/images/remove', { id, force }, 60_000);
  }
}
