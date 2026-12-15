// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { customServiceSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/services/create — a systemd unit for a program (Custom Service / templates). */
@Injectable()
export class CreateServiceCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof customServiceSchema>): Promise<{ ok: true; name: string }> {
    return this.host.run<{ ok: true; name: string }>('service.create', input.name, `Created the ${input.name} service`, '/v1/services/create', input, 150_000);
  }
}
