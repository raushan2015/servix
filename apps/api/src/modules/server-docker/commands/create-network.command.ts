// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/docker/networks */
@Injectable()
export class CreateNetworkCommand {
  constructor(private readonly host: HostActions) {}

  execute(name: string, driver: string): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('network.create', name, `Created network ${name} (${driver})`, '/v1/docker/networks/create', { name, driver }, 30_000);
  }
}
