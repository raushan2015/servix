// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { DockerUpdates } from '@servix/types';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/docker/updates/check — ask the registries now whether newer images are out for the containers. */
@Injectable()
export class CheckImageUpdatesCommand {
  constructor(private readonly host: HostActions) {}

  execute(): Promise<DockerUpdates> {
    return this.host.run<DockerUpdates>('docker.updates_check', 'docker', 'Checked the containers for newer images', '/v1/docker/updates/check', {}, 5 * 60_000);
  }
}
