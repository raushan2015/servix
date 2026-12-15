// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { serviceNameQuery } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/services/delete — remove a service created here. */
@Injectable()
export class DeleteServiceCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof serviceNameQuery>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('service.delete', input.name, `Deleted the ${input.name} service`, '/v1/services/delete', input, 90_000);
  }
}
