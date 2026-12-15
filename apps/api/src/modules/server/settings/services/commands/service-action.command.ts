// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { serviceActionSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

const DONE = { start: 'Started', stop: 'Stopped', restart: 'Restarted', reload: 'Reloaded' } as const;

/** POST /server/services/action — start, stop, restart or reload (services that keep the server up are refused). */
@Injectable()
export class ServiceActionCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof serviceActionSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('service.action', input.name, `${DONE[input.action]} ${input.name}`, '/v1/services/action', input, 150_000);
  }
}
