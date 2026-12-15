// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { editVmSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/vms/edit — the VM's definition written anew from the whole Edit VM form (a running VM takes it at its next start). */
@Injectable()
export class EditVmCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof editVmSchema>): Promise<{ ok: true; live: boolean }> {
    return this.host.run<{ ok: true; live: boolean }>(
      'vm.edit',
      input.name,
      input.newName && input.newName !== input.name ? `Edited VM ${input.name}, now called ${input.newName}` : `Edited VM ${input.name}`,
      '/v1/vms/edit',
      input,
      10 * 60_000,
    );
  }
}
