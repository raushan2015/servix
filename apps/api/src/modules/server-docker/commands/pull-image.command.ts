// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/docker/images/pull — waits for the pull to finish. */
@Injectable()
export class PullImageCommand {
  constructor(private readonly host: HostActions) {}

  execute(image: string): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('image.pull', image, `Pulled image ${image}`, '/v1/docker/images/pull', { image }, 15 * 60_000);
  }
}
