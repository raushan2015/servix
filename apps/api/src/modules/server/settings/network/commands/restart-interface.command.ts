// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { interfaceNameSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/network/restart — take an interface down and up again. */
@Injectable()
export class RestartInterfaceCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof interfaceNameSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('network.restart', input.name, `Restarted ${input.name}`, '/v1/network/restart', input, 150_000);
  }
}
