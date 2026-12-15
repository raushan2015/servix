// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { undefineVmSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/vms/delete — undefine a stopped VM, optionally with its disks. */
@Injectable()
export class DeleteVmCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof undefineVmSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>(
      'vm.delete',
      input.name,
      `Deleted VM ${input.name}${input.removeStorage ? ' and its disks' : ''}`,
      '/v1/vms/undefine',
      input,
      180_000,
    );
  }
}
