// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { netChangeIdSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/network/revert — undo a network change now. */
@Injectable()
export class RevertNetworkChangeCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof netChangeIdSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('network.revert', input.id, 'Undid the network change', '/v1/network/revert', input, 180_000);
  }
}
