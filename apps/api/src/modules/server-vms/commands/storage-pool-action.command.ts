// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { poolActionSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

const POOL_VERB: Record<string, string> = {
  start: 'Started',
  stop: 'Stopped',
  refresh: 'Refreshed',
};

/** POST /server/vms/pools/action — start/stop/refresh a pool. */
@Injectable()
export class StoragePoolActionCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof poolActionSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>(
      `vm.pool.${input.action}`,
      input.name,
      `${POOL_VERB[input.action]} storage pool ${input.name}`,
      '/v1/vms/pools/action',
      input,
      60_000,
    );
  }
}
