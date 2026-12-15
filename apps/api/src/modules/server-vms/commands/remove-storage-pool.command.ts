// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { vmNameSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/vms/pools/remove — stop and forget a pool (files stay). */
@Injectable()
export class RemoveStoragePoolCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof vmNameSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>(
      'vm.pool.remove',
      input.name,
      `Removed storage pool ${input.name}`,
      '/v1/vms/pools/action',
      { name: input.name, action: 'remove' },
      60_000,
    );
  }
}
