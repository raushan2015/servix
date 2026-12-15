// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { NetPending } from '@servix/types';
import type { addVlanSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/network/vlan — add a VLAN interface (rolled back unless confirmed). */
@Injectable()
export class AddVlanCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof addVlanSchema>): Promise<NetPending> {
    return this.host.run<NetPending>('network.vlan.add', `${input.parent}.${input.vlanId}`, `Added VLAN ${input.vlanId} on ${input.parent}`, '/v1/network/vlan', input, 180_000);
  }
}
