// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { addVmDiskSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/vms/disks — create an empty disk and attach it. */
@Injectable()
export class AddVmDiskCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof addVmDiskSchema>): Promise<{ target: string; live: boolean }> {
    return this.host.run<{ target: string; live: boolean }>(
      'vm.disk.add',
      input.name,
      `Added a ${input.sizeGb} GB disk to VM ${input.name}`,
      '/v1/vms/disks/add',
      input,
      180_000,
    );
  }
}
