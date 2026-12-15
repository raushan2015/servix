// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { unmountPartitionSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/storage/unmount — unmount a filesystem (system mounts are refused). */
@Injectable()
export class UnmountPartitionCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof unmountPartitionSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('storage.unmount', input.device, `Unmounted ${input.device}`, '/v1/storage/unmount', input, 90_000);
  }
}
