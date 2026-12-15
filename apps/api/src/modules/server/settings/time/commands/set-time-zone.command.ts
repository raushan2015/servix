// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { timeZoneSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/time/zone — time zone. */
@Injectable()
export class SetTimeZoneCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof timeZoneSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('time.zone', input.timeZone, `Set the time zone to ${input.timeZone}`, '/v1/time/zone', input, 60_000);
  }
}
