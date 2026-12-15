// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { vmNameSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/vms/networks/remove — stop and remove a network. */
@Injectable()
export class RemoveVmNetworkCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof vmNameSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>(
      'vm.network.remove',
      input.name,
      `Removed network ${input.name}`,
      '/v1/vms/networks/remove',
      input,
      60_000,
    );
  }
}
