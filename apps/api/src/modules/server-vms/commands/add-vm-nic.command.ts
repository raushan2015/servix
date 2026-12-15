// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { addVmNicSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/vms/nics — add a network card. */
@Injectable()
export class AddVmNicCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof addVmNicSchema>): Promise<{ mac: string | null; live: boolean }> {
    return this.host.run<{ mac: string | null; live: boolean }>('vm.nic_added', input.name, `Added a network card on ${input.source} to VM ${input.name}`, '/v1/vms/nics/add', input, 90_000);
  }
}
