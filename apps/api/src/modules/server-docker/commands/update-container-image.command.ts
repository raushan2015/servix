// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HostTask } from '@servix/types';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/**
 * POST /server/docker/containers/update-image — a container on the newest image of its tag: pull, make it again with
 * all its settings, delete the old image. Runs as a task (GET /server/tasks/:id follows it). Step-up required.
 */
@Injectable()
export class UpdateContainerImageCommand {
  constructor(private readonly host: HostActions) {}

  /** label: the container's name, for the record. */
  execute(id: string, label?: string): Promise<HostTask> {
    return this.host.run<HostTask>('container.update_image', label ?? id, `Started updating container ${label ?? id} to the newest image`, '/v1/docker/container/update-image', { id }, 60_000);
  }
}
