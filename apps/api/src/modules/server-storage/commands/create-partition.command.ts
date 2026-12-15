// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { StoragePartition } from '@servix/types';
import type { createPartitionSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/storage/partitions — new partition in the largest free gap, optionally formatted. */
@Injectable()
export class CreatePartitionCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof createPartitionSchema>): Promise<StoragePartition> {
    return this.host.run<StoragePartition>('storage.partition.create', input.disk, `Created a ${input.sizeMiB ? `${input.sizeMiB} MiB` : 'new'} partition on ${input.disk}${input.fsType ? ` (${input.fsType})` : ''}`, '/v1/storage/partitions/create', input, 660_000);
  }
}
