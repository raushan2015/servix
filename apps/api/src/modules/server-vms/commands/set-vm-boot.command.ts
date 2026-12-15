// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { vmBootSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/vms/boot — what the VM starts from, in order. */
@Injectable()
export class SetVmBootCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof vmBootSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('vm.boot_order', input.name, `Set the start order of VM ${input.name} to ${input.order.join(", ")}`, '/v1/vms/boot', input, 90_000);
  }
}
