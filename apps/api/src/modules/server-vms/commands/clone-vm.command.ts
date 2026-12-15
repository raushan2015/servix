// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { VmTask } from '@servix/types';
import type { cloneVmSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/vms/clone — copy a shut-down VM in the background; returns the task. */
@Injectable()
export class CloneVmCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof cloneVmSchema>): Promise<VmTask> {
    return this.host.run<VmTask>(
      'vm.clone',
      input.newName,
      `Started cloning VM ${input.name} to ${input.newName}`,
      '/v1/vms/clone',
      input,
      60_000,
    );
  }
}
