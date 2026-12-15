// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { removeVmDiskSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/vms/disks/remove — detach a disk, optionally deleting its file. Step-up required. */
@Injectable()
export class RemoveVmDiskCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof removeVmDiskSchema>): Promise<{ live: boolean; deleted: boolean }> {
    return this.host.run<{ live: boolean; deleted: boolean }>(
      'vm.disk.remove',
      input.name,
      `Removed disk ${input.target} from VM ${input.name}${input.deleteFile ? ' and deleted its file' : ''}`,
      '/v1/vms/disks/remove',
      input,
      180_000,
    );
  }
}
