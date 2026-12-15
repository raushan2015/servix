// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { vmNameSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/vms/force-off — pull the virtual power cord (virsh destroy). */
@Injectable()
export class ForceOffVmCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof vmNameSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>(
      'vm.destroy',
      input.name,
      `Forced VM ${input.name} off`,
      '/v1/vms/action',
      { name: input.name, action: 'destroy' },
      60_000,
    );
  }
}
