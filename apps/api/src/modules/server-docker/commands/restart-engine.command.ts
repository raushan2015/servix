// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HostTask } from '@servix/types';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/docker/engine/restart — restart Docker on the server (runs detached; containers stop and come back). Step-up required. */
@Injectable()
export class RestartEngineCommand {
  constructor(private readonly host: HostActions) {}

  execute(): Promise<HostTask> {
    return this.host.run<HostTask>('docker.engine_restart', 'docker', 'Restarted Docker', '/v1/docker/engine/restart', {}, 30_000);
  }
}
