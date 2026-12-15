// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { VmTask } from '@servix/types';
import type { createVmSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/vms — create (and start) a VM in the background; returns the task. */
@Injectable()
export class CreateVmCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof createVmSchema>): Promise<VmTask> {
    return this.host.run<VmTask>(
      'vm.create',
      input.name,
      `Started creating VM ${input.name}`,
      '/v1/vms/create',
      {
        ...input,
        template: input.source === 'template' ? input.template : undefined,
        isoPath: input.source === 'import' ? undefined : input.isoPath,
        importPath: input.source === 'import' ? input.importPath : undefined,
      },
      60_000,
    );
  }
}
