// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { netChangeIdSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/network/confirm — keep a network change (the browser can still reach the server). */
@Injectable()
export class ConfirmNetworkChangeCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof netChangeIdSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('network.confirm', input.id, 'Kept the network change', '/v1/network/confirm', input, 30_000);
  }
}
