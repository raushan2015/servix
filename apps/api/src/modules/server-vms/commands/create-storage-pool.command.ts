// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { storagePoolSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/vms/pools — folder-backed storage pool. */
@Injectable()
export class CreateStoragePoolCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof storagePoolSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>(
      'vm.pool.create',
      input.name,
      `Added storage pool ${input.name} at ${input.path}`,
      '/v1/vms/pools/create',
      input,
      60_000,
    );
  }
}
