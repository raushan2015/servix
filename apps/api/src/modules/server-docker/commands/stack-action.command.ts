// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { z } from 'zod';
import type { stackActionSchema } from '@servix/validation';
import { HostActions } from '../../../core/host-agent/host-actions.js';

const VERB: Record<string, string> = { start: 'Started', stop: 'Stopped', restart: 'Restarted', pause: 'Paused', unpause: 'Resumed', kill: 'Killed' };

/** POST /server/docker/stacks/action — start/stop/restart; down (step-up) for stacks deployed here. */
@Injectable()
export class StackActionCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof stackActionSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>(`stack.${input.action}`, input.name, `${input.action === 'down' ? 'Took down' : VERB[input.action]} stack ${input.name}`, '/v1/docker/stacks/action', input, 10 * 60_000);
  }
}
