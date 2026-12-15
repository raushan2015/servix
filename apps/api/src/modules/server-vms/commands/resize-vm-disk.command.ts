// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { resizeVmDiskSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/vms/disks/resize — grow a disk. */
@Injectable()
export class ResizeVmDiskCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof resizeVmDiskSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>(
      'vm.disk.resize',
      input.name,
      `Resized disk ${input.target} of VM ${input.name} to ${input.sizeGb} GB`,
      '/v1/vms/disks/resize',
      input,
      180_000,
    );
  }
}
