// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/docker/networks/remove — step-up required. */
@Injectable()
export class RemoveNetworkCommand {
  constructor(private readonly host: HostActions) {}

  execute(name: string): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('network.remove', name, `Removed network ${name}`, '/v1/docker/networks/remove', { name }, 30_000);
  }
}
