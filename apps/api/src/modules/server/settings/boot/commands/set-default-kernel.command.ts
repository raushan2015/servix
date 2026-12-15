// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { bootDefaultSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/boot/default — boot this entry by default. */
@Injectable()
export class SetDefaultKernelCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof bootDefaultSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('boot.default', input.entryId, `Set the default boot entry to ${input.entryId.split('>').pop()}`, '/v1/boot/default', input, 300_000);
  }
}
