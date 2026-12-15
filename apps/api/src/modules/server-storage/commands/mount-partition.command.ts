// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { mountPartitionSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/storage/mount — mount a filesystem under /mnt, /media or /srv (optionally at every boot). */
@Injectable()
export class MountPartitionCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof mountPartitionSchema>): Promise<{ mountPoint: string }> {
    return this.host.run<{ mountPoint: string }>('storage.mount', input.device, `Mounted ${input.device}${input.mountPoint ? ` at ${input.mountPoint}` : ''}${input.persist ? ' (at boot)' : ''}`, '/v1/storage/mount', input, 90_000);
  }
}
