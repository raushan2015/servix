// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { updateVmNicSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/vms/nics/update — another network, card type or cable state. */
@Injectable()
export class UpdateVmNicCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof updateVmNicSchema>): Promise<{ live: boolean }> {
    return this.host.run<{ live: boolean }>('vm.nic_changed', input.name, `Changed network card ${input.mac} of VM ${input.name}`, '/v1/vms/nics/update', input, 90_000);
  }
}
