// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { z } from 'zod';
import type { containerActionSchema } from '@servix/validation';
import { HostActions } from '../../../core/host-agent/host-actions.js';

const VERB: Record<string, string> = { start: 'Started', stop: 'Stopped', restart: 'Restarted', pause: 'Paused', unpause: 'Resumed', kill: 'Killed' };

/** POST /server/docker/containers/action — start/stop/restart/pause/unpause/kill. */
@Injectable()
export class ContainerActionCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof containerActionSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>(`container.${input.action}`, input.name ?? input.id.slice(0, 12), `${VERB[input.action]} container ${input.name ?? input.id.slice(0, 12)}`, '/v1/docker/container/action', input, 60_000);
  }
}
