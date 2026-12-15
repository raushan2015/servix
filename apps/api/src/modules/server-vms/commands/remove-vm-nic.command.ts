// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { removeVmNicSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/vms/nics/remove — unplug and remove a network card. */
@Injectable()
export class RemoveVmNicCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof removeVmNicSchema>): Promise<{ live: boolean }> {
    return this.host.run<{ live: boolean }>('vm.nic_removed', input.name, `Removed network card ${input.mac} from VM ${input.name}`, '/v1/vms/nics/remove', input, 90_000);
  }
}
