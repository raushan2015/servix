// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { storageDeviceSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/storage/partitions/delete — delete an unmounted, non-system partition. */
@Injectable()
export class DeletePartitionCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof storageDeviceSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('storage.partition.delete', input.device, `Deleted partition ${input.device}`, '/v1/storage/partitions/delete', input, 120_000);
  }
}
